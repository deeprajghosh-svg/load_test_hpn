import * as fs from 'fs';
import * as path from 'path';

export interface ActiveContractor {
  email: string;
  fullName: string;
  trade: string;
  companyName: string;
  status: string;
  registeredAt: string;
  pincode: string;
  vettingCompleted: boolean;
  walletFunded?: boolean;
  walletBalance?: number;
  secondaryTrade?: string;
  tertiaryTrade?: string;
  companyId?: number;
}

export interface GroupData {
  groupId: number;
  groupName: string;
  state: string;
  zipCodes: string[];
  activeContractors: ActiveContractor[];
}

export interface GroupIndexItem {
  groupId: number;
  groupName: string;
  state: string;
  zipCount: number;
  activeContractorCount: number;
  file: string;
}

const GROUPS_DIR = path.resolve(process.cwd(), 'data/groups');
const INDEX_FILE = path.join(GROUPS_DIR, 'index.json');
const CSV_FILE = path.resolve(
  process.cwd(),
  'HPN_SDA_Master_List_India_Team_v1.4.xlsx - ZIP Allocation.csv'
);

/**
 * Initializes the data/groups directory and individual group JSON files from CSV
 */
export function ensureGroupsInitialized(): void {
  if (!fs.existsSync(GROUPS_DIR)) {
    fs.mkdirSync(GROUPS_DIR, { recursive: true });
  }

  if (fs.existsSync(INDEX_FILE)) {
    return;
  }

  if (!fs.existsSync(CSV_FILE)) {
    console.warn(`[GroupAllocator] CSV file not found at ${CSV_FILE}`);
    return;
  }

  console.log('[GroupAllocator] Parsing CSV and building group files...');
  const csvContent = fs.readFileSync(CSV_FILE, 'utf8');
  const lines = csvContent.split(/\r?\n/);

  const groupMap = new Map<number, GroupData>();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const parts = line.match(/(?:,|\n|^)("(?:(?:"")*[^"]*)*"|[^",\n]*|(?:\n|$))/g);
    if (!parts) continue;

    const values = parts.map((v) => {
      let cleaned = v.replace(/^,/, '').trim();
      if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
        cleaned = cleaned.slice(1, -1).replace(/""/g, '"');
      }
      return cleaned;
    });

    if (values.length >= 8) {
      const zip = values[0];
      const state = values[1];
      const groupId = parseInt(values[6], 10);
      const groupName = values[7];

      if (isNaN(groupId)) continue;

      if (!groupMap.has(groupId)) {
        groupMap.set(groupId, {
          groupId,
          groupName,
          state,
          zipCodes: [],
          activeContractors: []
        });
      }

      if (zip && !groupMap.get(groupId)!.zipCodes.includes(zip)) {
        groupMap.get(groupId)!.zipCodes.push(zip);
      }
    }
  }

  const indexList: GroupIndexItem[] = [];

  for (const [groupId, data] of groupMap.entries()) {
    const filename = `group-${groupId}.json`;
    const filePath = path.join(GROUPS_DIR, filename);

    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    }

    indexList.push({
      groupId,
      groupName: data.groupName,
      state: data.state,
      zipCount: data.zipCodes.length,
      activeContractorCount: data.activeContractors.length,
      file: filename
    });
  }

  // Sort index by groupId
  indexList.sort((a, b) => a.groupId - b.groupId);
  fs.writeFileSync(INDEX_FILE, JSON.stringify(indexList, null, 2), 'utf8');
  console.log(`[GroupAllocator] Successfully initialized ${indexList.length} groups in ${GROUPS_DIR}`);
}

/**
 * Gets the group index list
 */
export function getGroupIndex(): GroupIndexItem[] {
  ensureGroupsInitialized();
  if (!fs.existsSync(INDEX_FILE)) return [];
  return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
}

/**
 * Picks a random group. Optionally prioritizes groups with fewer active contractors.
 */
export function getRandomGroup(excludeGroupIds: number[] = []): GroupData | null {
  ensureGroupsInitialized();
  const index = getGroupIndex().filter(g => !excludeGroupIds.includes(g.groupId));
  if (index.length === 0) return null;

  // Prioritize groups with 0 or 1 active contractors
  const underpopulated = index.filter(g => g.activeContractorCount < 2);
  const pool = underpopulated.length > 0 ? underpopulated : index;

  const chosenIndex = pool[Math.floor(Math.random() * pool.length)];
  return getGroupData(chosenIndex.groupId);
}

/**
 * Reads specific group data
 */
export function getGroupData(groupId: number): GroupData | null {
  ensureGroupsInitialized();
  const filePath = path.join(GROUPS_DIR, `group-${groupId}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/**
 * Gets a random ZIP from a given group
 */
export function getRandomZip(groupId: number): string {
  const group = getGroupData(groupId);
  if (!group || group.zipCodes.length === 0) return '04097';
  const randomIndex = Math.floor(Math.random() * group.zipCodes.length);
  return group.zipCodes[randomIndex];
}

/**
 * Saves an active contractor to the group file.
 * NOTE: Waitlisted contractors are NEVER saved to JSON.
 */
export function saveActiveContractor(groupId: number, contractor: ActiveContractor): void {
  ensureGroupsInitialized();
  const filePath = path.join(GROUPS_DIR, `group-${groupId}.json`);
  let group = getGroupData(groupId);

  if (!group) {
    group = {
      groupId,
      groupName: `Group ${groupId}`,
      state: 'US',
      zipCodes: [contractor.pincode],
      activeContractors: []
    };
  }

  // Deduplicate by email
  const existingIdx = group.activeContractors.findIndex(c => c.email.toLowerCase() === contractor.email.toLowerCase());
  if (existingIdx >= 0) {
    group.activeContractors[existingIdx] = { ...group.activeContractors[existingIdx], ...contractor };
  } else {
    group.activeContractors.push(contractor);
  }

  fs.writeFileSync(filePath, JSON.stringify(group, null, 2), 'utf8');

  // Update index file
  if (fs.existsSync(INDEX_FILE)) {
    const index: GroupIndexItem[] = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
    const item = index.find(g => g.groupId === groupId);
    if (item) {
      item.activeContractorCount = group.activeContractors.length;
      fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2), 'utf8');
    }
  }
}

/**
 * Returns all active contractors across all group files
 */
export function getAllActiveContractors(): Array<{ groupId: number; groupName: string; contractor: ActiveContractor }> {
  ensureGroupsInitialized();
  const index = getGroupIndex();
  const results: Array<{ groupId: number; groupName: string; contractor: ActiveContractor }> = [];

  for (const item of index) {
    if (item.activeContractorCount > 0) {
      const g = getGroupData(item.groupId);
      if (g) {
        for (const c of g.activeContractors) {
          results.push({ groupId: g.groupId, groupName: g.groupName, contractor: c });
        }
      }
    }
  }

  return results;
}
