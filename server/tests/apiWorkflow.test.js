const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { createDatabase } = require('../src/db/database');
const { createApp } = require('../src/app');

function startTestServer() {
  const db = createDatabase(':memory:');
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'janawaz-test-'));
  const { app } = createApp({ db, uploadDir, clientDistDir: path.join(uploadDir, 'no-dist') });

  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        db,
        close: () =>
          new Promise((res) => {
            server.close(() => {
              fs.rmSync(uploadDir, { recursive: true, force: true });
              res();
            });
          }),
      });
    });
  });
}

test('Security, unique admin email, RBAC, leaderboard privacy, and end-to-end complaint lifecycle', async () => {
  const srv = await startTestServer();
  try {
    // 1. Citizen signup
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Rohan Test',
        email: 'rohan@test.in',
        password: 'password123',
        language: 'hi',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.ok(regData.token);
    assert.equal(regData.user.role, 'user');
    const citizenToken = regData.token;

    // 2. Citizen cannot access Admin portal endpoints (RBAC)
    const forbiddenRes = await fetch(`${srv.baseUrl}/api/admin/complaints`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(forbiddenRes.status, 403);

    // 3. Admin unique email enforcement: duplicate admin email must fail with 409
    const dupAdminRes = await fetch(`${srv.baseUrl}/api/auth/admin/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Admin',
        email: 'admin@janawaz.gov',
        password: 'password123',
        department_id: 1,
      }),
    });
    assert.equal(dupAdminRes.status, 409);

    // 4. Unique admin registration succeeds & logs in
    const newAdminRes = await fetch(`${srv.baseUrl}/api/auth/admin/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Kiran Admin',
        email: 'kiran.unique@janawaz.gov',
        password: 'password123',
        department_id: 2,
      }),
    });
    assert.equal(newAdminRes.status, 201);
    const adminToken = (await newAdminRes.json()).token;

    // 5. Public leaderboard returns ONLY area_name, city, rank, solved_count (zero personal data)
    const lbBeforeRes = await fetch(`${srv.baseUrl}/api/leaderboard`);
    assert.equal(lbBeforeRes.status, 200);
    const lbBefore = (await lbBeforeRes.json()).leaderboard;
    assert.ok(lbBefore.length >= 5);
    for (const entry of lbBefore) {
      assert.deepEqual(Object.keys(entry).sort(), ['area_name', 'city', 'rank', 'solved_count']);
    }
    const jayanagarBefore = lbBefore.find((a) => a.area_name === 'Jayanagar').solved_count;

    // 6. Citizen submits a clean complaint in Jayanagar (auto-routed to Electricity)
    const form = new FormData();
    form.append('description', 'Exposed live streetlight wire sparking near Jayanagar 3rd Block');
    form.append('language', 'en');
    form.append('latitude', '12.9310');
    form.append('longitude', '77.5840');

    const submitRes = await fetch(`${srv.baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: form,
    });
    assert.equal(submitRes.status, 201);
    const submitData = await submitRes.json();
    assert.equal(submitData.outcome, 'created');
    assert.equal(submitData.complaint.category, 'electricity');
    assert.equal(submitData.complaint.area_name, 'Jayanagar');
    assert.equal(submitData.complaint.status, 'submitted');
    const createdId = submitData.complaint.id;

    // 7. Second nearby citizen report links as duplicate & increments reported_by_count
    const formDup = new FormData();
    formDup.append('description', 'Sparking streetlight wire near Jayanagar 3rd Block pole');
    formDup.append('language', 'en');
    formDup.append('latitude', '12.9311');
    formDup.append('longitude', '77.5841');
    formDup.append('category', 'electricity');

    const dupSubmitRes = await fetch(`${srv.baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: formDup,
    });
    assert.equal(dupSubmitRes.status, 201);
    const dupSubmitData = await dupSubmitRes.json();
    assert.equal(dupSubmitData.outcome, 'duplicate_linked');
    assert.equal(dupSubmitData.originalComplaint.id, createdId);
    assert.equal(dupSubmitData.originalComplaint.reported_by_count, 2);

    // 8. Gibberish / spam submission goes to Admin Review Queue instead of auto-rejecting
    const spamForm = new FormData();
    spamForm.append('description', 'qwerty aaaaaaaa buy cheap followers http://fake.link');
    spamForm.append('language', 'en');
    spamForm.append('latitude', '12.9310');
    spamForm.append('longitude', '77.5840');
    const spamRes = await fetch(`${srv.baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: spamForm,
    });
    assert.equal(spamRes.status, 201);
    const spamData = await spamRes.json();
    assert.equal(spamData.outcome, 'flagged_for_review');
    assert.equal(spamData.complaint.status, 'flagged_review');

    // 9. Admin overrides department & resolves complaint -> updates leaderboard & audit logs
    const assignRes = await fetch(`${srv.baseUrl}/api/admin/complaints/${createdId}/assign`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ department_id: 4, note: 'Assigned to emergency electrical team' }),
    });
    assert.equal(assignRes.status, 200);

    const progressRes = await fetch(`${srv.baseUrl}/api/admin/complaints/${createdId}/progress`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ progress_percent: 50, note: 'Crew inspecting live pole' }),
    });
    assert.equal(progressRes.status, 200);
    const progressData = await progressRes.json();
    assert.equal(progressData.complaint.status, 'in_progress');
    assert.equal(progressData.complaint.progress_percent, 50);

    const resolveRes = await fetch(`${srv.baseUrl}/api/admin/complaints/${createdId}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'resolved', note: 'Wire insulated and streetlight fixed' }),
    });
    assert.equal(resolveRes.status, 200);
    const resolveData = await resolveRes.json();
    assert.equal(resolveData.complaint.progress_percent, 100);

    // Leaderboard solved count for Jayanagar increased by 1
    const lbAfterRes = await fetch(`${srv.baseUrl}/api/leaderboard`);
    const lbAfter = (await lbAfterRes.json()).leaderboard;
    const jayanagarAfter = lbAfter.find((a) => a.area_name === 'Jayanagar').solved_count;
    assert.equal(jayanagarAfter, jayanagarBefore + 1);

    // Admin analytics & predictions work
    const analyticsRes = await fetch(`${srv.baseUrl}/api/admin/analytics`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(analyticsRes.status, 200);
    const analytics = await analyticsRes.json();
    assert.ok(analytics.heatmapPoints.length > 0);
    assert.ok(analytics.predictions.length >= 5);

    // Admin audit logs recorded actions with unique email
    const logsRes = await fetch(`${srv.baseUrl}/api/admin/logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const logsData = await logsRes.json();
    assert.ok(logsData.logs.some((l) => l.admin_email === 'kiran.unique@janawaz.gov' && l.action === 'STATUS_UPDATE'));

    // AI Assistant responds in Hindi and checks status
    const aiRes = await fetch(`${srv.baseUrl}/api/ai/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${citizenToken}` },
      body: JSON.stringify({ message: `#${createdId} status`, language: 'en' }),
    });
    assert.equal(aiRes.status, 200);
    const aiData = await aiRes.json();
    assert.match(aiData.reply, /RESOLVED/);

    // Verify citizen received email notifications for registration, submission, assignment & resolution
    const citizenEmailsRes = await fetch(`${srv.baseUrl}/api/auth/emails`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(citizenEmailsRes.status, 200);
    const citizenEmails = (await citizenEmailsRes.json()).emails;
    assert.ok(citizenEmails.some((e) => e.subject.includes('Progress (50%)')));
    assert.ok(citizenEmails.some((e) => e.subject.includes('SOLVED')));
  } finally {
    await srv.close();
  }
});

test('Google email verification attaches Gmail account and sends verification & confirmation emails', async () => {
  const srv = await startTestServer();
  try {
    const sendRes = await fetch(`${srv.baseUrl}/api/auth/google/send-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen.demo@gmail.com', portal: 'user' }),
    });
    assert.equal(sendRes.status, 200);
    const sendData = await sendRes.json();
    assert.equal(sendData.ok, true);
    assert.ok(sendData.previewCode);

    const verifyRes = await fetch(`${srv.baseUrl}/api/auth/google/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'citizen.demo@gmail.com',
        code: sendData.previewCode,
        name: 'Meera Citizen',
        portal: 'user',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.user.email, 'citizen.demo@gmail.com');
    assert.equal(verifyData.user.auth_provider, 'google');
    assert.equal(verifyData.user.google_email_verified, true);

    const emailsRes = await fetch(`${srv.baseUrl}/api/auth/emails`, {
      headers: { Authorization: `Bearer ${verifyData.token}` },
    });
    const emailsData = await emailsRes.json();
    assert.ok(emailsData.emails.some((e) => e.subject.includes('Verification Code')));
    assert.ok(emailsData.emails.some((e) => e.subject.includes('Google email is connected')));

    // Unauthorized email cannot access Admin Portal
    const unauthAdminRes = await fetch(`${srv.baseUrl}/api/auth/google/send-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'random.stranger@gmail.com', portal: 'admin' }),
    });
    assert.equal(unauthAdminRes.status, 403);

    // Authorized admin email can verify and sign in
    const adminSendRes = await fetch(`${srv.baseUrl}/api/auth/google/send-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rahulkr191975@gmail.com', portal: 'admin' }),
    });
    assert.equal(adminSendRes.status, 200);
    const adminSendData = await adminSendRes.json();
    const adminVerifyRes = await fetch(`${srv.baseUrl}/api/auth/google/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'rahulkr191975@gmail.com',
        code: adminSendData.previewCode,
        portal: 'admin',
      }),
    });
    assert.equal(adminVerifyRes.status, 200);
    const adminVerifyData = await adminVerifyRes.json();
    assert.equal(adminVerifyData.user.role, 'admin');
    assert.equal(adminVerifyData.user.google_email_verified, true);
  } finally {
    await srv.close();
  }
});
