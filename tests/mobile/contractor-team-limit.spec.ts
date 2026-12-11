import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { createGuerrillaInbox } from '../../utils/guerrilla-mail';

const SERIAL = process.env.ANDROID_SERIAL || 'emulator-5554';
const PACKAGE = 'com.homeprofessionalnetwork.app';
const ACTIVITY = '.MainActivity';
const QA_SCRIPT = path.join(
  process.env.HOME || '/home/wadmin',
  '.gemini/config/plugins/android-emulator-qa/scripts/android-qa.py'
);
const OUT_DIR = path.resolve(process.cwd(), 'android-qa-output');

function adb(cmd: string): string {
  return execSync(`adb -s ${SERIAL} ${cmd}`, { encoding: 'utf8' }).trim();
}

function dumpAndSummarize(): string {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const uiXml = path.join(OUT_DIR, 'ui.xml');
  const uiSummary = path.join(OUT_DIR, 'ui-summary.txt');
  execSync(`python3 "${QA_SCRIPT}" dump-ui --serial ${SERIAL} --out "${uiXml}"`);
  execSync(`python3 "${QA_SCRIPT}" summarize-ui --input "${uiXml}" --out "${uiSummary}"`);
  return fs.readFileSync(uiSummary, 'utf8');
}

function pickCoords(target: string): string {
  const uiXml = path.join(OUT_DIR, 'ui.xml');
  return execSync(`python3 "${QA_SCRIPT}" pick --input "${uiXml}" --target "${target}"`, {
    encoding: 'utf8',
  }).trim();
}

test.describe('Mobile APK (Android): Contractor Team & Rep Limit', () => {
  test.setTimeout(180000);

  test('Verify Team tab rep count, Add Member availability under limit, and blocking at cap', async () => {
    const devices = execSync('adb devices', { encoding: 'utf8' });
    expect(devices).toContain(SERIAL);

    // Launch app and navigate: More -> My Profile -> Edit Company Profile -> Team
    adb(`shell am start -n ${PACKAGE}/${ACTIVITY}`);
    execSync('sleep 3');

    let summary = dumpAndSummarize();
    if (summary.includes('More Tab 5 of 5')) {
      const moreCoords = pickCoords('More Tab 5 of 5');
      adb(`shell input tap ${moreCoords}`);
      execSync('sleep 2');
      summary = dumpAndSummarize();
    }

    if (summary.includes('My Profile')) {
      const profileCoords = pickCoords('My Profile');
      adb(`shell input tap ${profileCoords}`);
      execSync('sleep 2');
      summary = dumpAndSummarize();
    }

    if (summary.includes('Edit Company Profile')) {
      adb('shell input tap 540 701');
      execSync('sleep 2');
      summary = dumpAndSummarize();
    }

    // Open Team tab
    const teamMatch = summary.match(/Team \((\d+)\/(\d+)\)/);
    expect(teamMatch).not.toBeNull();
    const currentCount = Number(teamMatch![1]);
    const maxLimit = Number(teamMatch![2]);

    adb('shell input tap 784 773');
    execSync('sleep 2');
    summary = dumpAndSummarize();

    expect(summary).toContain(`Add up to ${maxLimit} people associated with your company`);

    if (currentCount >= maxLimit) {
      // At cap: + Add Member must NOT be present
      expect(summary).not.toContain('+ Add Member');
      console.log(`✅ Mobile verified: Team (${currentCount}/${maxLimit}) blocks adding more members.`);
    } else {
      // Below cap: + Add Member must be visible and functional
      expect(summary).toContain('+ Add Member');
      adb('shell input tap 810 1118');
      execSync('sleep 2');

      const repInbox = await createGuerrillaInbox();
      adb('shell input tap 540 1529');
      execSync('sleep 1');
      adb('shell input text "Mobile%sQA%sMember"');
      adb('shell input keyevent 61');
      adb(`shell input text "${repInbox.email}"`);
      adb('shell input keyevent 61');
      adb('shell input text "5085554321"');
      adb('shell input keyevent 4');
      execSync('sleep 1');
      adb('shell input swipe 540 1800 540 500 300');
      execSync('sleep 1');

      dumpAndSummarize();
      const saveCoords = pickCoords('Save Member');
      adb(`shell input tap ${saveCoords}`);
      execSync('sleep 4');

      const updatedSummary = dumpAndSummarize();
      expect(updatedSummary).toContain(`Team (${currentCount + 1}/${maxLimit})`);
      console.log(`✅ Mobile verified: Added member ${repInbox.email} -> Team (${currentCount + 1}/${maxLimit}).`);
    }
  });
});
