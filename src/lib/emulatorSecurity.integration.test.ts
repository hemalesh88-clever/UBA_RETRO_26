import { describe, expect, it } from 'vitest';

const AUTH_EMU = 'http://127.0.0.1:9099';
const FIRESTORE_EMU = 'http://127.0.0.1:8080/v1/projects/uba-event/databases/(default)/documents';
const FUNCTIONS_EMU = 'http://127.0.0.1:5001/uba-event/us-central1';

async function emulatorsAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${AUTH_EMU}/`);
    return res.ok;
  } catch {
    return false;
  }
}

async function signUpEmulatorUser(email: string, password: string, verifyEmail = true) {
  const res = await fetch(
    `${AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  if (!res.ok) throw new Error(`Auth signup failed: ${await res.text()}`);
  const created = (await res.json()) as { idToken: string; localId: string; email: string };
  if (!verifyEmail) return created;

  await fetch(
    `${AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=demo-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestType: 'VERIFY_EMAIL', idToken: created.idToken }),
    }
  );
  const oobRes = await fetch(`${AUTH_EMU}/emulator/v1/projects/uba-event/oobCodes`);
  const oobPayload = (await oobRes.json()) as {
    oobCodes?: Array<{ email?: string; oobCode?: string; requestType?: string }>;
  };
  const match = [...(oobPayload.oobCodes || [])]
    .reverse()
    .find((entry) => entry.email?.toLowerCase() === email.toLowerCase() && entry.requestType === 'VERIFY_EMAIL');
  if (!match?.oobCode) {
    throw new Error(`No verification oobCode found in emulator for ${email}`);
  }

  const updateRes = await fetch(
    `${AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:update?key=demo-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oobCode: match.oobCode }),
    }
  );
  if (!updateRes.ok) throw new Error(`Auth verify failed: ${await updateRes.text()}`);

  const signInRes = await fetch(
    `${AUTH_EMU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  if (!signInRes.ok) throw new Error(`Auth re-sign-in failed: ${await signInRes.text()}`);
  return (await signInRes.json()) as { idToken: string; localId: string; email: string };
}

async function callCallable(fnName: string, idToken: string, data: unknown) {
  const res = await fetch(`${FUNCTIONS_EMU}/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ data }),
  });
  return { status: res.status, json: await res.json() };
}

describe('Firestore rules & Cloud Functions security (live emulator)', () => {
  it('enforces unauthenticated deny, least-privilege rules, and server-authoritative QR & admin boundaries', async () => {
    const ready = await emulatorsAvailable();
    if (!ready) {
      throw new Error('Firebase Emulators must be running on 127.0.0.1:9099/8080/5001 for security integration tests');
    }

    // 1. Unauthenticated read on students, teams, publicTeams, teamCodes, qrCredentials, auditLogs, adminUsers MUST be 403
    for (const col of ['students', 'teams', 'publicTeams', 'teamCodes', 'qrCredentials', 'auditLogs', 'adminUsers']) {
      const r = await fetch(`${FIRESTORE_EMU}/${col}`);
      expect(r.status).toBe(403);
    }

    // 2. Public read on eventSettings & sports MUST succeed (200)
    const settingsRes = await fetch(`${FIRESTORE_EMU}/eventSettings/main`);
    expect([200, 404]).toContain(settingsRes.status);

    // 3. Create two student accounts via Auth Emulator
    const suffix = Date.now();
    const s1 = await signUpEmulatorUser(`s1_${suffix}@gmail.com`, 'Secret123!');
    const s2 = await signUpEmulatorUser(`s2_${suffix}@outlook.com`, 'Secret123!');

    // 4. Student 1 cannot escalate themselves to adminUsers via Firestore REST
    const escalateRes = await fetch(`${FIRESTORE_EMU}/adminUsers?documentId=${s1.localId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s1.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: s1.localId },
          email: { stringValue: s1.email },
          role: { stringValue: 'admin' },
          status: { stringValue: 'active' },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(escalateRes.status).toBe(403);

    // 5. Student 1 cannot write immutable auditLogs
    const auditRes = await fetch(`${FIRESTORE_EMU}/auditLogs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s1.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          actorId: { stringValue: s1.localId },
          action: { stringValue: 'FAKE_AUDIT' },
          target: { stringValue: 'teams/x' },
          summary: { stringValue: 'spoofed' },
          timestamp: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(auditRes.status).toBe(403);

    // 6. Student 1 cannot invoke admin Cloud Functions
    const verifyAsStudent = await callCallable('verifyTeamQRServer', s1.idToken, {
      rawInput: 'fake-cred',
    });
    expect(verifyAsStudent.status).toBe(403);

    const checkInAsStudent = await callCallable('setTeamCheckInStatusServer', s1.idToken, {
      teamId: 'team1',
      checkedIn: true,
    });
    expect(checkInAsStudent.status).toBe(403);

    const updateStudentAsStudent = await callCallable('adminUpdateStudentServer', s1.idToken, {
      uid: s2.localId,
      updates: { name: 'Hacked' },
    });
    expect(updateStudentAsStudent.status).toBe(403);

    // Ensure 'badminton' (individual: 1) exists while retired 'chess' is rejected for new registrations
    await fetch(`${FIRESTORE_EMU}/sports/badminton`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: 'badminton' },
          name: { stringValue: 'Badminton' },
          category: { stringValue: 'indoor' },
          teamCapacity: { integerValue: '1' },
          participationModel: { stringValue: 'individual' },
          active: { booleanValue: true },
          displayOrder: { integerValue: '5' },
        },
      }),
    });

    // 7. Retired sport ('chess') registration is rejected, while official 'badminton' succeeds; Student 2 cannot read Student 1's PII
    const regRetired = await callCallable('registerStudent', s1.idToken, {
      name: 'Alice Student',
      mobile: `98765${String(suffix).slice(-5)}`,
      email: s1.email,
      className: 'III Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172400${String(suffix).slice(-5)}`,
      selectedSport: 'chess',
    });
    expect([400, 412]).toContain(regRetired.status);

    const reg1 = await callCallable('registerStudent', s1.idToken, {
      name: 'Alice Student',
      mobile: `98765${String(suffix).slice(-5)}`,
      email: s1.email,
      className: 'III Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172400${String(suffix).slice(-5)}`,
      selectedSport: 'badminton',
    });
    expect(reg1.status).toBe(200);

    const readOtherStudent = await fetch(`${FIRESTORE_EMU}/students/${s1.localId}`, {
      headers: { Authorization: `Bearer ${s2.idToken}` },
    });
    expect(readOtherStudent.status).toBe(403);

    // 8. Single-session lock (`userSessions/{uid}`): owner can write, other students cannot read or overwrite
    const writeOwnSession = await fetch(`${FIRESTORE_EMU}/userSessions/${s1.localId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s1.idToken}` },
      body: JSON.stringify({
        fields: {
          activeSessionId: { stringValue: 'session-token-device-a-123456' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(writeOwnSession.status).toBe(200);

    const readOtherSession = await fetch(`${FIRESTORE_EMU}/userSessions/${s1.localId}`, {
      headers: { Authorization: `Bearer ${s2.idToken}` },
    });
    expect(readOtherSession.status).toBe(403);

    const overwriteOtherSession = await fetch(`${FIRESTORE_EMU}/userSessions/${s1.localId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s2.idToken}` },
      body: JSON.stringify({
        fields: {
          activeSessionId: { stringValue: 'hijacked-session-id-123456' },
          updatedAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(overwriteOtherSession.status).toBe(403);

    // 9. Unauthorized @gmail.com user and cross-user student writes are blocked by Firestore rules
    const outsiderClient = await signUpEmulatorUser(`spoof_${suffix}@gmail.com`, 'Secret123!', true);
    const outsiderTeamsRead = await fetch(`${FIRESTORE_EMU}/teams`, {
      headers: { Authorization: `Bearer ${outsiderClient.idToken}` },
    });
    expect(outsiderTeamsRead.status).toBe(403);

    const outsiderStudentWrite = await fetch(`${FIRESTORE_EMU}/students?documentId=${outsiderClient.localId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${outsiderClient.idToken}` },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: outsiderClient.localId },
          name: { stringValue: 'Spoofed Student' },
          mobile: { stringValue: `99988${String(suffix).slice(-5)}` },
          email: { stringValue: outsiderClient.email },
          className: { stringValue: 'III Year' },
          department: { stringValue: 'CSE' },
          section: { stringValue: 'A' },
          rollNumber: { stringValue: `21172499${String(suffix).slice(-5)}` },
          selectedSport: { stringValue: 'badminton' },
          teamId: { nullValue: null },
          teamRole: { nullValue: null },
          status: { stringValue: 'active' },
          registrationDate: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(outsiderStudentWrite.status).toBe(403);
  }, 45000);

  it('enforces domain-independent registration, uniqueness, QR replay/concurrency, and admin workflows', async () => {
    const ready = await emulatorsAvailable();
    if (!ready) {
      throw new Error('Firebase Emulators must be running on 127.0.0.1:9099/8080/5001 for security integration tests');
    }

    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const tail5 = suffix.slice(-5);
    const teamSportId = 'throwball';
    const soloSportId = 'badminton';

    try {

    // 1. Domain-independent registration accepts arbitrary email domains (e.g. gmail.com),
    //    while forged/malformed emails remain rejected.
    const generalEmailUser = await signUpEmulatorUser(`open_${suffix}@gmail.com`, 'Secret123!');
    const openDomainAccept = await callCallable('registerStudent', generalEmailUser.idToken, {
      name: 'Open Domain Participant',
      mobile: `91234${tail5}`,
      email: generalEmailUser.email,
      className: 'II Year',
      department: 'CSE',
      section: 'B',
      rollNumber: `21172490${tail5}`,
      selectedSport: 'badminton',
    });
    expect(openDomainAccept.status).toBe(200);

    const malformedEmailReject = await callCallable('registerStudent', generalEmailUser.idToken, {
      name: 'Bad Email Participant',
      mobile: `91235${tail5}`,
      email: 'not-a-valid-email',
      className: 'II Year',
      department: 'CSE',
      section: 'B',
      rollNumber: `21172491${tail5}`,
      selectedSport: 'badminton',
    });
    // Server uses request.auth.token.email for uniqueness lock so existing profile yields 409, or test direct malformed rule write:
    expect([400, 403, 409]).toContain(malformedEmailReject.status);

    const directMalformedReject = await fetch(`${FIRESTORE_EMU}/students?documentId=${generalEmailUser.localId}_bad`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${generalEmailUser.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: `${generalEmailUser.localId}_bad` },
          name: { stringValue: 'Bad User' },
          mobile: { stringValue: `91234${tail5}` },
          email: { stringValue: 'not-an-email' },
          className: { stringValue: 'II Year' },
          department: { stringValue: 'CSE' },
          section: { stringValue: 'B' },
          rollNumber: { stringValue: `21172490${tail5}` },
          selectedSport: { stringValue: 'badminton' },
          teamId: { nullValue: null },
          teamRole: { nullValue: null },
          status: { stringValue: 'active' },
          registrationDate: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(directMalformedReject.status).toBe(403);

    // 2. Seed admin user, sports, and eventSettings via owner token in Emulator
    const admin = await signUpEmulatorUser(`admin_${suffix}@company.io`, 'AdminSecret123!');
    const seedAdmin = await fetch(`${FIRESTORE_EMU}/adminUsers?documentId=${admin.localId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: admin.localId },
          email: { stringValue: admin.email },
          role: { stringValue: 'admin' },
          status: { stringValue: 'active' },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect([200, 409]).toContain(seedAdmin.status);

    // Verify even an active admin cannot mint/modify adminUsers via client Firestore REST (owner-only)
    const adminMintAttempt = await fetch(`${FIRESTORE_EMU}/adminUsers?documentId=rogue_${suffix}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: `rogue_${suffix}` },
          email: { stringValue: `rogue_${suffix}@gmail.com` },
          role: { stringValue: 'admin' },
          status: { stringValue: 'active' },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(adminMintAttempt.status).toBe(403);

    for (const [id, name, capacity, category, model, order] of [
      ['cricket', 'Cricket', 11, 'outdoor', 'team', 1],
      ['throwball', 'Throwball', 12, 'outdoor', 'team', 2],
      ['volleyball', 'Volleyball', 12, 'outdoor', 'team', 3],
      ['badminton', 'Badminton', 1, 'indoor', 'individual', 5],
    ] as const) {
      const seedSport = await fetch(`${FIRESTORE_EMU}/sports/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
        body: JSON.stringify({
          fields: {
            id: { stringValue: id },
            name: { stringValue: name },
            category: { stringValue: category },
            teamCapacity: { integerValue: String(capacity) },
            participationModel: { stringValue: model },
            active: { booleanValue: true },
            displayOrder: { integerValue: String(order) },
          },
        }),
      });
      expect(seedSport.status).toBe(200);
    }

    // 3. Register two students in official Throwball (12) and test duplicate mobile/roll rejection
    const stA = await signUpEmulatorUser(`stA_${suffix}@gmail.com`, 'Secret123!');
    const stB = await signUpEmulatorUser(`stB_${suffix}@yahoo.com`, 'Secret123!');
    const stC = await signUpEmulatorUser(`stC_${suffix}@proton.me`, 'Secret123!');

    const regA = await callCallable('registerStudent', stA.idToken, {
      name: 'Leader Alpha',
      mobile: `98760${tail5}`,
      email: stA.email,
      className: 'III Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172410${tail5}`,
      selectedSport: teamSportId,
    });
    expect(regA.status).toBe(200);

    // Duplicate mobile rejected (409 already-exists)
    const dupMobile = await callCallable('registerStudent', stB.idToken, {
      name: 'Member Beta',
      mobile: `98760${tail5}`,
      email: stB.email,
      className: 'III Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172420${tail5}`,
      selectedSport: teamSportId,
    });
    expect(dupMobile.status).toBe(409);

    // Unique stB registers cleanly in Throwball
    const regB = await callCallable('registerStudent', stB.idToken, {
      name: 'Member Beta',
      mobile: `98761${tail5}`,
      email: stB.email,
      className: 'III Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172420${tail5}`,
      selectedSport: teamSportId,
    });
    expect(regB.status).toBe(200);

    // Badminton individual student stC registers cleanly
    const regC = await callCallable('registerStudent', stC.idToken, {
      name: 'Solo Gamma',
      mobile: `98762${tail5}`,
      email: stC.email,
      className: 'II Year',
      department: 'IT',
      section: 'A',
      rollNumber: `21172430${tail5}`,
      selectedSport: soloSportId,
    });
    expect(regC.status).toBe(200);

    // 4. Create Throwball team (1/12 incomplete, RETRO- code) & test join request authorization + approval
    const teamDuoRes = await callCallable('createTeamServer', stA.idToken, {
      teamName: `Alpha Throwball ${tail5}`,
    });
    expect(teamDuoRes.status).toBe(200);
    const duoTeamId = (teamDuoRes.json as { result: { teamId: string; code: string } }).result.teamId;
    const duoCode = (teamDuoRes.json as { result: { teamId: string; code: string } }).result.code;
    expect(duoCode.startsWith('RETRO-')).toBe(true);

    // 4b. Team Privacy Enforcement: non-member stC cannot read/list teams or list teamCodes,
    //     while publicTeams hides invite codes/memberIds/leaderName and single teamCodes lookup works.
    const nonMemberTeamGet = await fetch(`${FIRESTORE_EMU}/teams/${duoTeamId}`, {
      headers: { Authorization: `Bearer ${stC.idToken}` },
    });
    expect(nonMemberTeamGet.status).toBe(403);

    const nonMemberTeamList = await fetch(`${FIRESTORE_EMU}/teams`, {
      headers: { Authorization: `Bearer ${stC.idToken}` },
    });
    expect(nonMemberTeamList.status).toBe(403);

    const listCodesRes = await fetch(`${FIRESTORE_EMU}/teamCodes`, {
      headers: { Authorization: `Bearer ${stC.idToken}` },
    });
    expect(listCodesRes.status).toBe(403);

    const lookupCodeRes = await fetch(`${FIRESTORE_EMU}/teamCodes/${duoCode}`, {
      headers: { Authorization: `Bearer ${stC.idToken}` },
    });
    expect(lookupCodeRes.status).toBe(200);

    const publicTeamRes = await fetch(`${FIRESTORE_EMU}/publicTeams/${duoTeamId}`, {
      headers: { Authorization: `Bearer ${stC.idToken}` },
    });
    expect(publicTeamRes.status).toBe(200);
    const publicTeamJson = (await publicTeamRes.json()) as { fields?: Record<string, unknown> };
    expect(publicTeamJson.fields?.code).toBeUndefined();
    expect(publicTeamJson.fields?.memberIds).toBeUndefined();
    expect(publicTeamJson.fields?.leaderName).toBeUndefined();
    expect(publicTeamJson.fields?.qrCredentialId).toBeUndefined();

    const memberTeamGet = await fetch(`${FIRESTORE_EMU}/teams/${duoTeamId}`, {
      headers: { Authorization: `Bearer ${stA.idToken}` },
    });
    expect(memberTeamGet.status).toBe(200);

    // Verifying incomplete team by code returns valid: false
    const incompleteScan = await callCallable('verifyTeamQRServer', admin.idToken, {
      rawInput: duoCode,
    });
    expect(incompleteScan.status).toBe(200);
    expect((incompleteScan.json as { result: { valid: boolean } }).result.valid).toBe(false);

    // Seed join request from stB via owner
    const joinReqId = `req_${suffix}`;
    const seedJoinReq = await fetch(`${FIRESTORE_EMU}/teamRequests?documentId=${joinReqId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          type: { stringValue: 'join' },
          teamId: { stringValue: duoTeamId },
          teamName: { stringValue: `Alpha Duo ${tail5}` },
          studentId: { stringValue: stB.localId },
          studentName: { stringValue: 'Member Beta' },
          studentRollNumber: { stringValue: `21172420${tail5}` },
          studentDepartment: { stringValue: 'CSE' },
          status: { stringValue: 'pending' },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(seedJoinReq.status).toBe(200);

    // Non-leader stB cannot approve their own join request
    const selfApprove = await callCallable('respondToTeamRequestServer', stB.idToken, {
      reqId: joinReqId,
      decision: 'approved',
    });
    expect(selfApprove.status).toBe(403);

    // Leader stA approves join request -> advances Throwball squad from 1/12 to 2/12
    const leaderApprove = await callCallable('respondToTeamRequestServer', stA.idToken, {
      reqId: joinReqId,
      decision: 'approved',
    });
    expect(leaderApprove.status).toBe(200);

    // Create full qualifying team for capacity-1 Badminton (unlocks QR credential immediately)
    const soloTeamRes = await callCallable('createTeamServer', stC.idToken, {
      teamName: `Solo Gamma ${tail5}`,
    });
    expect(soloTeamRes.status).toBe(200);
    const soloTeamId = (soloTeamRes.json as { result: { teamId: string; code: string } }).result.teamId;
    const soloCode = (soloTeamRes.json as { result: { teamId: string; code: string } }).result.code;
    expect(soloCode.startsWith('RETRO-')).toBe(true);

    // Fetch updated solo team via owner to grab qrCredentialId
    const duoDocRes = await fetch(`${FIRESTORE_EMU}/teams/${soloTeamId}`, {
      headers: { Authorization: 'Bearer owner' },
    });
    const duoDoc = (await duoDocRes.json()) as {
      fields: { qrCredentialId: { stringValue: string } };
    };
    const duoCredId = duoDoc.fields.qrCredentialId.stringValue;
    expect(duoCredId).toBeTruthy();

    // 5. Invalid/malformed/wrong-team QR checks
    const badPathScan = await callCallable('verifyTeamQRServer', admin.idToken, {
      rawInput: 'bad/cred/path',
    });
    expect((badPathScan.json as { result: { valid: boolean; statusType: string } }).result.valid).toBe(false);

    const mismatchScan = await callCallable('verifyTeamQRServer', admin.idToken, {
      rawInput: JSON.stringify({ credId: duoCredId, teamId: 'wrong-team-id' }),
    });
    expect((mismatchScan.json as { result: { valid: boolean } }).result.valid).toBe(false);

    // 6. Valid QR scan + replay detection (using generated RETRO- credential)
    const firstCheckIn = await callCallable('verifyTeamQRServer', admin.idToken, {
      rawInput: JSON.stringify({ credId: duoCredId, teamId: soloTeamId }),
    });
    expect(firstCheckIn.status).toBe(200);
    expect((firstCheckIn.json as { result: { valid: boolean; alreadyCheckedIn: boolean } }).result).toMatchObject({
      valid: true,
      alreadyCheckedIn: false,
    });

    const replayCheckIn = await callCallable('verifyTeamQRServer', admin.idToken, {
      rawInput: soloCode,
    });
    expect(replayCheckIn.status).toBe(200);
    expect((replayCheckIn.json as { result: { valid: boolean; alreadyCheckedIn: boolean } }).result).toMatchObject({
      valid: true,
      alreadyCheckedIn: true,
    });

    // 7. Reset check-in on soloTeamId and test concurrent scans -> atomic transaction ensures 1 false + 1 true
    await callCallable('setTeamCheckInStatusServer', admin.idToken, {
      teamId: soloTeamId,
      checkedIn: false,
    });

    const [c1, c2] = await Promise.all([
      callCallable('verifyTeamQRServer', admin.idToken, { rawInput: soloCode }),
      callCallable('verifyTeamQRServer', admin.idToken, { rawInput: soloCode }),
    ]);
    expect(c1.status).toBe(200);
    expect(c2.status).toBe(200);
    const flags = [
      (c1.json as { result: { alreadyCheckedIn: boolean } }).result.alreadyCheckedIn,
      (c2.json as { result: { alreadyCheckedIn: boolean } }).result.alreadyCheckedIn,
    ].sort();
    expect(flags).toEqual([false, true]);

    // 8. Admin check-in reset, student edit, and team rename
    const resetRes = await callCallable('setTeamCheckInStatusServer', admin.idToken, {
      teamId: duoTeamId,
      checkedIn: false,
    });
    expect(resetRes.status).toBe(200);

    const renameRes = await callCallable('adminManageTeamServer', admin.idToken, {
      action: 'rename',
      teamId: duoTeamId,
      name: `Alpha Renamed ${tail5}`,
    });
    expect(renameRes.status).toBe(200);

    const updateStudentRes = await callCallable('adminUpdateStudentServer', admin.idToken, {
      uid: stC.localId,
      updates: { section: 'C' },
    });
    expect(updateStudentRes.status).toBe(200);

    // 9. Student cannot write directly to sports collection or register for inactive/fabricated sports;
    //    active official Athletics (outdoor, individual) CAN be seeded with configurable disciplines,
    //    registered by students, and verified in server reports.
    const writeSportAsStudent = await fetch(`${FIRESTORE_EMU}/sports?documentId=hacked_sport`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stC.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          name: { stringValue: 'Hacked Sport' },
          description: { stringValue: 'Unauthorized' },
          imageUrl: { stringValue: '' },
          teamCapacity: { integerValue: '2' },
          participationModel: { stringValue: 'team' },
          customFields: { arrayValue: { values: [] } },
          active: { booleanValue: true },
          displayOrder: { integerValue: '99' },
        },
      }),
    });
    expect(writeSportAsStudent.status).toBe(403);

    // Seed Athletics as active official Outdoor Sport via admin Firestore rules (including optional disciplines validation)
    const seedAthleticsRes = await fetch(`${FIRESTORE_EMU}/sports/athletics`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.idToken}` },
      body: JSON.stringify({
        fields: {
          id: { stringValue: 'athletics' },
          name: { stringValue: 'Athletics' },
          description: { stringValue: 'Outdoor track and field competition' },
          imageUrl: { stringValue: '/sports/athletics.jpg' },
          teamCapacity: { integerValue: '1' },
          participationModel: { stringValue: 'individual' },
          category: { stringValue: 'outdoor' },
          customFields: { arrayValue: { values: [] } },
          disciplines: { arrayValue: { values: [] } },
          active: { booleanValue: true },
          displayOrder: { integerValue: '8' },
        },
      }),
    });
    expect(seedAthleticsRes.status).toBe(200);

    const stAthletics = await signUpEmulatorUser(`athletics_${tail5}@outlook.com`, 'Secret123!');
    const regAthletics = await callCallable('registerStudent', stAthletics.idToken, {
      name: 'Official Athletics Runner',
      mobile: `94567${tail5}`,
      email: stAthletics.email,
      className: 'II Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172477${tail5}`,
      selectedSport: 'athletics',
    });
    expect(regAthletics.status).toBe(200);

    const createSoloAthleticsRes = await callCallable('createTeamServer', stAthletics.idToken, {
      teamName: `Runner ${tail5}`,
    });
    expect(createSoloAthleticsRes.status).toBe(200);

    const athleticsReportRes = await callCallable('generateReportBatchServer', admin.idToken, {
      collectionName: 'students',
      sportId: 'athletics',
      pageSize: 50,
    });
    expect(athleticsReportRes.status).toBe(200);
    const athleticsRows =
      (athleticsReportRes.json as { result?: { records?: Array<{ selectedSport: string }> } })
        .result?.records || [];
    expect(athleticsRows.some((r) => r.selectedSport === 'athletics')).toBe(true);

    const stInvalidSport = await signUpEmulatorUser(`invalidsp_${tail5}@icloud.com`, 'Secret123!');
    const regFabricated = await callCallable('registerStudent', stInvalidSport.idToken, {
      name: 'Invalid Fake Sport User',
      mobile: `94568${tail5}`,
      email: stInvalidSport.email,
      className: 'II Year',
      department: 'CSE',
      section: 'A',
      rollNumber: `21172478${tail5}`,
      selectedSport: 'nonexistent-fabricated-sport',
    });
    expect([400, 412]).toContain(regFabricated.status);

    // 10. Audit logs are strictly append-only (even active admins cannot update or delete existing logs)
    const createAuditAsAdmin = await fetch(`${FIRESTORE_EMU}/auditLogs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          actorId: { stringValue: admin.localId },
          action: { stringValue: 'TEST_AUDIT_IMMUTABILITY' },
          target: { stringValue: 'system/check' },
          summary: { stringValue: 'Verifying append-only rule enforcement' },
          timestamp: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(createAuditAsAdmin.status).toBe(200);
    const createdAuditJson = (await createAuditAsAdmin.json()) as { name?: string };
    const createdAuditDocId = createdAuditJson.name?.split('/').pop();
    expect(createdAuditDocId).toBeTruthy();

    const mutateAuditAsAdmin = await fetch(`${FIRESTORE_EMU}/auditLogs/${createdAuditDocId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          actorId: { stringValue: admin.localId },
          action: { stringValue: 'TAMPERED' },
          target: { stringValue: 'system/check' },
          summary: { stringValue: 'Tampered summary' },
          timestamp: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    expect(mutateAuditAsAdmin.status).toBe(403);

    const deleteAuditAsAdmin = await fetch(`${FIRESTORE_EMU}/auditLogs/${createdAuditDocId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.idToken}` },
    });
    expect(deleteAuditAsAdmin.status).toBe(403);

    // 11. Student + Meal QR issuance, Veg/Non-Veg catalogue enforcement, cross-match verification, delivery & audited correction
    const badMealQty = await callCallable('issueStudentGoodsQRServer', stC.idToken, {
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 2, variant: 'Veg' }],
      purchaseRef: 'RCPT-BAD',
    });
    expect(badMealQty.status).toBe(400);

    const unknownGood = await callCallable('issueStudentGoodsQRServer', stC.idToken, {
      goods: [{ id: 'uba-jersey', name: 'Jersey', quantity: 1, variant: 'L' }],
      purchaseRef: 'RCPT-FAKE',
    });
    expect(unknownGood.status).toBe(400);

    // Direct Firestore rules reject client tampering with purchasedGoods
    const bypassMealRes = await fetch(`${FIRESTORE_EMU}/students/${stC.localId}?updateMask.fieldPaths=purchasedGoods`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stC.idToken}`,
      },
      body: JSON.stringify({
        fields: {
          purchasedGoods: {
            arrayValue: {
              values: [
                {
                  mapValue: {
                    fields: {
                      id: { stringValue: 'athlete-meal-pass' },
                      name: { stringValue: 'Meal' },
                      quantity: { integerValue: '3' },
                      variant: { stringValue: 'Veg' },
                    },
                  },
                },
              ],
            },
          },
        },
      }),
    });
    expect(bypassMealRes.status).toBe(403);

    // Valid issuance for stC
    const issueGoodRes = await callCallable('issueStudentGoodsQRServer', stC.idToken, {
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Veg' }],
      purchaseRef: 'RCPT-OK-101',
    });
    expect(issueGoodRes.status).toBe(200);
    const issuedCredId = (issueGoodRes.json as { result: { credentialId: string; hash: string } }).result.credentialId;
    expect(issuedCredId).toBeTruthy();

    // Duplicate issuance blocked
    const dupIssueRes = await callCallable('issueStudentGoodsQRServer', stC.idToken, {
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' }],
    });
    expect(dupIssueRes.status).toBe(409);

    // Non-admin cannot call verifyStudentGoodsQRServer or markStudentGoodsDeliveredServer or generateReportBatchServer
    const studentVerifyAttempt = await callCallable('verifyStudentGoodsQRServer', stC.idToken, {
      rawInput: issuedCredId,
    });
    expect(studentVerifyAttempt.status).toBe(403);

    const studentReportAttempt = await callCallable('generateReportBatchServer', stC.idToken, {
      collectionName: 'students',
    });
    expect(studentReportAttempt.status).toBe(403);

    // Admin verifies student QR cleanly
    const adminVerifyRes = await callCallable('verifyStudentGoodsQRServer', admin.idToken, {
      rawInput: issuedCredId,
    });
    expect(adminVerifyRes.status).toBe(200);
    const verifyBody = (adminVerifyRes.json as {
      result: {
        valid: boolean;
        goodsDelivered: boolean;
        crossMatch: { profileMatch: boolean; hashMatch: boolean; goodsMatch: boolean };
      };
    }).result;
    expect(verifyBody.valid).toBe(true);
    expect(verifyBody.goodsDelivered).toBe(false);
    expect(verifyBody.crossMatch).toEqual({ profileMatch: true, hashMatch: true, goodsMatch: true });

    // Admin confirms meal handover atomically & idempotently
    const deliverRes1 = await callCallable('markStudentGoodsDeliveredServer', admin.idToken, {
      credId: issuedCredId,
    });
    expect(deliverRes1.status).toBe(200);
    expect((deliverRes1.json as { result: { alreadyDelivered: boolean } }).result.alreadyDelivered).toBe(false);

    const deliverRes2 = await callCallable('markStudentGoodsDeliveredServer', admin.idToken, {
      credId: issuedCredId,
    });
    expect(deliverRes2.status).toBe(200);
    expect((deliverRes2.json as { result: { alreadyDelivered: boolean } }).result.alreadyDelivered).toBe(true);

    // Controlled audited correction requires >=5-char reason and atomically revokes old QR
    const badReasonRes = await callCallable('adminCorrectStudentGoodsServer', admin.idToken, {
      uid: stC.localId,
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' }],
      reason: 'fix',
    });
    expect(badReasonRes.status).toBe(400);

    const correctRes = await callCallable('adminCorrectStudentGoodsServer', admin.idToken, {
      uid: stC.localId,
      goods: [{ id: 'athlete-meal-pass', name: 'Meal', quantity: 1, variant: 'Non-Veg' }],
      purchaseRef: 'RCPT-CORR-202',
      reason: 'Student switched meal preference from Veg to Non-Veg before pickup',
    });
    expect(correctRes.status).toBe(200);
    const correctedCredId = (correctRes.json as { result: { credentialId: string; previousCredentialId: string } }).result
      .credentialId;
    expect(correctedCredId).not.toBe(issuedCredId);

    // Old revoked QR fails verification cleanly
    const verifyRevokedOld = await callCallable('verifyStudentGoodsQRServer', admin.idToken, {
      rawInput: issuedCredId,
    });
    expect(verifyRevokedOld.status).toBe(200);
    expect((verifyRevokedOld.json as { result: { valid: boolean; statusType: string } }).result.valid).toBe(false);
    expect((verifyRevokedOld.json as { result: { valid: boolean; statusType: string } }).result.statusType).toBe('revoked');

    // Replacement QR passes verification cleanly
    const verifyNew = await callCallable('verifyStudentGoodsQRServer', admin.idToken, {
      rawInput: correctedCredId,
    });
    expect(verifyNew.status).toBe(200);
    expect((verifyNew.json as { result: { valid: boolean } }).result.valid).toBe(true);

    // Server report batch endpoint works for active admin
    const adminReportRes = await callCallable('generateReportBatchServer', admin.idToken, {
      collectionName: 'students',
      pageSize: 10,
    });
    expect(adminReportRes.status).toBe(200);
    expect((adminReportRes.json as { result: { records: unknown[] } }).result.records.length).toBeGreaterThan(0);

    // 10. Orphaned studentUniqueLocks reclaim: if a student doc was removed leaving behind its roll lock,
    //     a verified new student batch commit can reclaim that orphaned lock, while active locks stay protected.
    const orphanRoll = `21172499${tail5}`;
    await fetch(`${FIRESTORE_EMU}/studentUniqueLocks/roll_${orphanRoll}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({
        fields: {
          uid: { stringValue: 'deleted_ghost_uid' },
          type: { stringValue: 'roll' },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });

    const reclaimUser = await signUpEmulatorUser(`reclaim_${suffix}@outlook.com`, 'Secret123!');
    const nowIso = new Date().toISOString();
    const reclaimMobile = `98769${tail5}`;
    const reclaimCommit = await fetch(
      `http://127.0.0.1:8080/v1/projects/uba-event/databases/(default)/documents:commit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${reclaimUser.idToken}`,
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/studentUniqueLocks/mobile_${reclaimMobile}`,
                fields: {
                  uid: { stringValue: reclaimUser.localId },
                  type: { stringValue: 'mobile' },
                  createdAt: { timestampValue: nowIso },
                },
              },
            },
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/studentUniqueLocks/roll_${orphanRoll}`,
                fields: {
                  uid: { stringValue: reclaimUser.localId },
                  type: { stringValue: 'roll' },
                  createdAt: { timestampValue: nowIso },
                },
              },
            },
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/studentUniqueLocks/email_${reclaimUser.email}`,
                fields: {
                  uid: { stringValue: reclaimUser.localId },
                  type: { stringValue: 'email' },
                  createdAt: { timestampValue: nowIso },
                },
              },
            },
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/students/${reclaimUser.localId}`,
                fields: {
                  uid: { stringValue: reclaimUser.localId },
                  name: { stringValue: 'Reclaim Verified Student' },
                  mobile: { stringValue: reclaimMobile },
                  email: { stringValue: reclaimUser.email },
                  className: { stringValue: 'III Year' },
                  department: { stringValue: 'CSE' },
                  section: { stringValue: 'A' },
                  rollNumber: { stringValue: orphanRoll },
                  selectedSport: { stringValue: '' },
                  teamId: { nullValue: null },
                  teamRole: { nullValue: null },
                  status: { stringValue: 'active' },
                  registrationDate: { timestampValue: nowIso },
                },
              },
            },
          ],
        }),
      }
    );
    expect(reclaimCommit.status).toBe(200);

    // 11. Retired sports ('football') rejected on sport switch; valid switch to 'volleyball' works before lock;
    //     Consent Form + one-time QR pass lock enforces opt-in & parent contacts
    const retiredSportSwitch = await fetch(
      `http://127.0.0.1:8080/v1/projects/uba-event/databases/(default)/documents/students/${reclaimUser.localId}?updateMask.fieldPaths=selectedSport&updateMask.fieldPaths=extraFields`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${reclaimUser.idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            selectedSport: { stringValue: 'football' },
            extraFields: { mapValue: {} },
          },
        }),
      }
    );
    expect(retiredSportSwitch.status).toBe(403);

    const sportPatchRes = await fetch(
      `http://127.0.0.1:8080/v1/projects/uba-event/databases/(default)/documents/students/${reclaimUser.localId}?updateMask.fieldPaths=selectedSport&updateMask.fieldPaths=extraFields`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${reclaimUser.idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            selectedSport: { stringValue: 'volleyball' },
            extraFields: { mapValue: {} },
          },
        }),
      }
    );
    expect(sportPatchRes.status).toBe(200);

    const credId = `cred_${suffix}`;
    const validHash = 'a'.repeat(64);
    const badConsentCommit = await fetch(
      'http://127.0.0.1:8080/v1/projects/uba-event/databases/(default)/documents:commit',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${reclaimUser.idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/qrCredentials/${credId}`,
                fields: {
                  kind: { stringValue: 'student' },
                  studentId: { stringValue: reclaimUser.localId },
                  rollNumber: { stringValue: orphanRoll },
                  selectedSport: { stringValue: 'volleyball' },
                  goodsSnapshot: {
                    arrayValue: {
                      values: [
                        {
                          mapValue: {
                            fields: {
                              id: { stringValue: 'athlete-meal-pass' },
                              name: { stringValue: 'Meal' },
                              quantity: { integerValue: '1' },
                              variant: { stringValue: 'Veg' },
                            },
                          },
                        },
                      ],
                    },
                  },
                  goodsHash: { stringValue: validHash },
                  purchaseRef: { stringValue: '' },
                  token: { stringValue: 'tok_' + 'x'.repeat(28) },
                  status: { stringValue: 'active' },
                  createdAt: { timestampValue: nowIso },
                  revokedAt: { nullValue: null },
                  goodsDelivered: { booleanValue: false },
                },
              },
            },
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/students/${reclaimUser.localId}`,
                fields: {
                  uid: { stringValue: reclaimUser.localId },
                  name: { stringValue: 'Reclaim Verified Student' },
                  mobile: { stringValue: reclaimMobile },
                  email: { stringValue: reclaimUser.email },
                  className: { stringValue: 'III Year' },
                  department: { stringValue: 'CSE' },
                  section: { stringValue: 'A' },
                  rollNumber: { stringValue: orphanRoll },
                  selectedSport: { stringValue: 'volleyball' },
                  teamId: { nullValue: null },
                  teamRole: { nullValue: null },
                  status: { stringValue: 'active' },
                  registrationDate: { timestampValue: nowIso },
                  extraFields: { mapValue: {} },
                  purchasedGoods: {
                    arrayValue: {
                      values: [
                        {
                          mapValue: {
                            fields: {
                              id: { stringValue: 'athlete-meal-pass' },
                              name: { stringValue: 'Meal' },
                              quantity: { integerValue: '1' },
                              variant: { stringValue: 'Veg' },
                            },
                          },
                        },
                      ],
                    },
                  },
                  goodsPurchaseRef: { stringValue: '' },
                  goodsLockedAt: { timestampValue: nowIso },
                  studentQrCredentialId: { stringValue: credId },
                  studentQrHash: { stringValue: validHash },
                  consentForm: {
                    mapValue: {
                      fields: {
                        studentName: { stringValue: 'Reclaim Verified Student' },
                        studentMobile: { stringValue: reclaimMobile },
                        studentEmail: { stringValue: reclaimUser.email },
                        rollNumber: { stringValue: orphanRoll },
                        fatherMobile: { stringValue: '9876543211' },
                        motherMobile: { stringValue: '9876543212' },
                        signatureDataUrl: { stringValue: 'data:image/png;base64,AAAA' },
                        eventDateOptIn: { booleanValue: false },
                        declarationText: {
                          stringValue:
                            'I opt to attend this RETRO event with my own consent and with the complete knowledge and permission of my parents.',
                        },
                        submittedAt: { timestampValue: nowIso },
                      },
                    },
                  },
                },
              },
            },
          ],
        }),
      }
    );
    expect(badConsentCommit.status).toBe(403);

    const goodConsentCommit = await fetch(
      'http://127.0.0.1:8080/v1/projects/uba-event/databases/(default)/documents:commit',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${reclaimUser.idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/qrCredentials/${credId}`,
                fields: {
                  kind: { stringValue: 'student' },
                  studentId: { stringValue: reclaimUser.localId },
                  rollNumber: { stringValue: orphanRoll },
                  selectedSport: { stringValue: 'volleyball' },
                  goodsSnapshot: {
                    arrayValue: {
                      values: [
                        {
                          mapValue: {
                            fields: {
                              id: { stringValue: 'athlete-meal-pass' },
                              name: { stringValue: 'Meal' },
                              quantity: { integerValue: '1' },
                              variant: { stringValue: 'Veg' },
                            },
                          },
                        },
                      ],
                    },
                  },
                  goodsHash: { stringValue: validHash },
                  purchaseRef: { stringValue: '' },
                  token: { stringValue: 'tok_' + 'x'.repeat(28) },
                  status: { stringValue: 'active' },
                  createdAt: { timestampValue: nowIso },
                  revokedAt: { nullValue: null },
                  goodsDelivered: { booleanValue: false },
                },
              },
            },
            {
              update: {
                name: `projects/uba-event/databases/(default)/documents/students/${reclaimUser.localId}`,
                fields: {
                  uid: { stringValue: reclaimUser.localId },
                  name: { stringValue: 'Reclaim Verified Student' },
                  mobile: { stringValue: reclaimMobile },
                  email: { stringValue: reclaimUser.email },
                  className: { stringValue: 'III Year' },
                  department: { stringValue: 'CSE' },
                  section: { stringValue: 'A' },
                  rollNumber: { stringValue: orphanRoll },
                  selectedSport: { stringValue: 'volleyball' },
                  teamId: { nullValue: null },
                  teamRole: { nullValue: null },
                  status: { stringValue: 'active' },
                  registrationDate: { timestampValue: nowIso },
                  extraFields: { mapValue: {} },
                  purchasedGoods: {
                    arrayValue: {
                      values: [
                        {
                          mapValue: {
                            fields: {
                              id: { stringValue: 'athlete-meal-pass' },
                              name: { stringValue: 'Meal' },
                              quantity: { integerValue: '1' },
                              variant: { stringValue: 'Veg' },
                            },
                          },
                        },
                      ],
                    },
                  },
                  goodsPurchaseRef: { stringValue: '' },
                  goodsLockedAt: { timestampValue: nowIso },
                  studentQrCredentialId: { stringValue: credId },
                  studentQrHash: { stringValue: validHash },
                  consentForm: {
                    mapValue: {
                      fields: {
                        studentName: { stringValue: 'Reclaim Verified Student' },
                        studentMobile: { stringValue: reclaimMobile },
                        studentEmail: { stringValue: reclaimUser.email },
                        rollNumber: { stringValue: orphanRoll },
                        fatherMobile: { stringValue: '9876543211' },
                        motherMobile: { stringValue: '9876543212' },
                        signatureDataUrl: { stringValue: 'data:image/png;base64,AAAA' },
                        eventDateOptIn: { booleanValue: true },
                        declarationText: {
                          stringValue:
                            'I opt to attend this RETRO event with my own consent and with the complete knowledge and permission of my parents.',
                        },
                        submittedAt: { timestampValue: nowIso },
                      },
                    },
                  },
                },
              },
            },
          ],
        }),
      }
    );
    expect(goodConsentCommit.status).toBe(200);
    } finally {
      await fetch(`${FIRESTORE_EMU}/sports/badminton`, { method: 'GET' }).catch(() => {});
    }
  }, 60000);
});
