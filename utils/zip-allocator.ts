import * as fs from 'fs';
import * as path from 'path';

export interface ZipAllocationRecord {
  zipCode: string;
  state: string;
  county: string;
  city: string;
  sdaExternalId: string;
  sdaName: string;
  groupExternalId: string;
  groupName: string;
  groupSeq: string;
  sdaSource: string;
  groupSource: string;
  overallConfidence: string;
}

let cachedRecords: ZipAllocationRecord[] | null = null;

/**
 * Loads and parses the ZIP Allocation CSV.
 */
export function loadZipAllocations(): ZipAllocationRecord[] {
  if (cachedRecords) {
    return cachedRecords;
  }

  const csvPath = path.resolve(
    process.cwd(),
    'HPN_SDA_Master_List_India_Team_v1.4.xlsx - ZIP Allocation.csv'
  );

  if (!fs.existsSync(csvPath)) {
    console.warn(`⚠️ ZIP Allocation CSV not found at: ${csvPath}`);
    return [];
  }

  const content = fs.readFileSync(csvPath, 'utf8');
  const lines = content.split(/\r?\n/);
  const records: ZipAllocationRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Simple parser for CSV with quoted strings
    const match = line.match(/(?:,|\n|^)("(?:(?:"")*[^"]*)*"|[^",\n]*|(?:\n|$))/g);
    if (!match) continue;

    const values = match.map((v) => {
      let cleaned = v.replace(/^,/, '').trim();
      if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
        cleaned = cleaned.slice(1, -1).replace(/""/g, '"');
      }
      return cleaned;
    });

    if (values.length >= 8) {
      records.push({
        zipCode: values[0].padStart(5, '0'),
        state: values[1],
        county: values[2],
        city: values[3],
        sdaExternalId: values[4],
        sdaName: values[5],
        groupExternalId: values[6],
        groupName: values[7],
        groupSeq: values[8] || '',
        sdaSource: values[9] || '',
        groupSource: values[10] || '',
        overallConfidence: values[11] || '',
      });
    }
  }

  cachedRecords = records;
  return records;
}

/**
 * Gets info for a specific 5-digit ZIP code.
 */
export function getZipInfo(zipCode: string): ZipAllocationRecord | undefined {
  const padded = zipCode.padStart(5, '0');
  const records = loadZipAllocations();
  return records.find((r) => r.zipCode === padded);
}

/**
 * Returns all ZIP codes mapped to a particular Group Name (e.g. "Augusta, ME", "Albany").
 */
export function getZipsByGroup(groupName: string): string[] {
  const records = loadZipAllocations();
  const lowerGroup = groupName.toLowerCase();
  return records
    .filter((r) => r.groupName.toLowerCase().includes(lowerGroup))
    .map((r) => r.zipCode);
}

/**
 * Returns all ZIP codes for a particular State (e.g. "ME", "NY", "NH").
 */
export function getZipsByState(stateCode: string): string[] {
  const records = loadZipAllocations();
  const upperState = stateCode.toUpperCase();
  return records.filter((r) => r.state.toUpperCase() === upperState).map((r) => r.zipCode);
}

/**
 * Returns a list of unique group names in the allocation master list.
 */
export function getAllGroups(): string[] {
  const records = loadZipAllocations();
  return Array.from(new Set(records.map((r) => r.groupName).filter(Boolean)));
}

/**
 * Returns a random valid ZIP code belonging to the specified Group Name.
 */
export function getRandomZipForGroup(groupName: string): string | undefined {
  const zips = getZipsByGroup(groupName);
  if (zips.length === 0) return undefined;
  return zips[Math.floor(Math.random() * zips.length)];
}
