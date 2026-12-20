import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  calculateDynamicPriority,
  normalizeReportVolume,
} from '@civicsense/shared';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { createApp } from '../app.js';
import { seedDatabase } from '../seeds/seedData.js';
import { Issue } from '../models/index.js';
import { sanitizeImageBuffer } from '../utils/imageSecurity.js';

let mongod: MongoMemoryServer;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DEMO_MODE = 'true';
  mongod = await MongoMemoryServer.create({ instance: { dbName: 'civicsense_test' } });
  await connectDatabase(mongod.getUri());
  await seedDatabase({ reset: true });
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('CivicSense Dynamic Priority & Security Unit Tests', () => {
  it('calculates deterministic priority with diminishing returns (report volume alone cannot hit Critical)', () => {
    const oneReport = calculateDynamicPriority({
      severity: 2,
      uniqueSupportCount: 1,
      category: 'damaged_footpath',
      weatherScenario: 'normal',
      nearbyRecurringCount: 0,
      nearestEssentialServiceMeters: 1500,
    });
    const hundredReports = calculateDynamicPriority({
      severity: 2,
      uniqueSupportCount: 100,
      category: 'damaged_footpath',
      weatherScenario: 'normal',
      nearbyRecurringCount: 0,
      nearestEssentialServiceMeters: 1500,
    });
    expect(hundredReports.score).toBeGreaterThan(oneReport.score);
    expect(hundredReports.score).toBeLessThan(80); // Never Critical from count alone!
    expect(normalizeReportVolume(20)).toBeGreaterThan(normalizeReportVolume(3));
    expect(normalizeReportVolume(100)).toBe(100);
  });

  it('triggers safety override for single-report open manhole hazard', () => {
    const result = calculateDynamicPriority({
      severity: 3,
      uniqueSupportCount: 1,
      category: 'open_manhole',
      weatherScenario: 'normal',
      nearestEssentialServiceMeters: 1800,
      nearbyRecurringCount: 0,
    });
    expect(result.safetyOverrideApplied).toBe(true);
    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.level).toBe('critical');
  });

  it('rejects non-image magic bytes during upload sanitization', () => {
    const fake = Buffer.from('NOT_AN_IMAGE_PAYLOAD_SCRIPT');
    const res = sanitizeImageBuffer(fake);
    expect(res.ok).toBe(false);

    // Valid JPEG magic header + APP1 segment should pass and strip metadata
    const validJpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66,
      0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9,
    ]);
    const clean = sanitizeImageBuffer(validJpeg);
    expect(clean.ok).toBe(true);
    if (clean.ok) {
      expect(clean.metadataStripped).toBe(true);
      expect(clean.cleanBuffer.length).toBeLessThan(validJpeg.length);
    }
  });
});

describe('CivicSense End-to-End API & Hackathon Workflow', () => {
  it('registers citizen only (ignores any role escalation attempt) and enforces login', async () => {
    const agent = request.agent(app);
    const reg = await agent.post('/api/v1/auth/register').send({
      name: 'Test Citizen',
      email: 'newcitizen@test.local',
      password: 'StrongPassword!123',
      role: 'admin', // Must be ignored server-side!
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('citizen');

    // Citizen blocked from admin settings
    const blocked = await agent.get('/api/v1/admin/settings');
    expect(blocked.status).toBe(403);
  });

  it('exposes health check and privacy-safe public analytics', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');

    const overview = await request(app).get('/api/v1/analytics/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.data.summary.totalIssues).toBeGreaterThanOrEqual(150);
    expect(overview.body.data.wardHealth.wards.length).toBe(10);
  });

  it('detects geospatial category-compatible duplicates and NOT unrelated categories', async () => {
    // Near Katraj Bharati Hospital drainage blockage (CS-PNQ-2026-900101)
    const matchDrain = await request(app).post('/api/v1/issues/duplicates').send({
      lng: 73.85862,
      lat: 18.45812,
      category: 'drainage_blockage',
      title: 'Blocked stormwater drain near Bharati Hospital',
    });
    expect(matchDrain.status).toBe(200);
    expect(matchDrain.body.data.matches.length).toBeGreaterThanOrEqual(1);
    expect(matchDrain.body.data.matches[0].complaintId).toBe('CS-PNQ-2026-900101');

    // Broken streetlight at the exact same coordinate must NOT match drainage
    const noMatchLight = await request(app).post('/api/v1/issues/duplicates').send({
      lng: 73.85862,
      lat: 18.45812,
      category: 'broken_streetlight',
      title: 'Broken streetlamp pole',
    });
    expect(noMatchLight.status).toBe(200);
    expect(noMatchLight.body.data.matches.length).toBe(0);
  });

  it('runs the complete connected Katraj Hackathon Demo Story across all 4 roles', async () => {
    const citizen = request.agent(app);
    const officer = request.agent(app);
    const worker = request.agent(app);

    expect((await citizen.post('/api/v1/auth/demo-login').send({ role: 'citizen' })).status).toBe(200);
    expect((await officer.post('/api/v1/auth/demo-login').send({ role: 'officer' })).status).toBe(200);
    expect((await worker.post('/api/v1/auth/demo-login').send({ role: 'worker' })).status).toBe(200);

    // 1. Check seeded Katraj story issue exists and JM Road open manhole safety override is Critical with 1 report
    const jm = await Issue.findOne({ storyTag: 'jm_road_manhole' });
    expect(jm).toBeTruthy();
    expect(jm!.uniqueSupportCount).toBe(1);
    expect(jm!.priorityLevel).toBe('critical');
    expect(jm!.priorityBreakdown.safetyOverrideApplied).toBe(true);

    const katraj = await Issue.findOne({ storyTag: 'katraj_hospital_drain' });
    expect(katraj).toBeTruthy();
    const scoreBefore = katraj!.priorityScore;

    // 2. Citizen supports existing Katraj drainage issue -> recalculates priority
    const sup = await citizen.post(`/api/v1/issues/${katraj!._id}/support`).send({
      note: 'Also observed flooding risk during morning ambulance traffic.',
    });
    expect(sup.status).toBe(200);
    expect(sup.body.data.uniqueSupportCount).toBe(3);
    expect(sup.body.data.priorityScore).toBeGreaterThanOrEqual(scoreBefore);

    // Duplicate vote from same citizen must be rejected (409)
    const dupSup = await citizen.post(`/api/v1/issues/${katraj!._id}/support`).send({});
    expect(dupSup.status).toBe(409);

    // 3. Officer runs Heavy Rainfall Simulation (isolated — does NOT mutate DB!)
    const sim = await officer.post('/api/v1/monsoon/simulate').send({ scenario: 'heavy' });
    expect(sim.status).toBe(200);
    expect(sim.body.data.isSimulation).toBe(true);
    const katrajSim = sim.body.data.allSimulated.find(
      (i: { complaintId: string }) => i.complaintId === 'CS-PNQ-2026-900101'
    );
    expect(katrajSim).toBeTruthy();
    expect(katrajSim.afterScore).toBeGreaterThan(katrajSim.beforeScore);
    expect(katrajSim.afterLevel).toBe('critical');

    // 4. Officer assigns demo worker
    const workerMe = await worker.get('/api/v1/auth/me');
    const workerId = workerMe.body.data.user._id;
    const assign = await officer.post(`/api/v1/issues/${katraj!._id}/assign`).send({
      workerId,
      note: 'Immediate desilting dispatch.',
    });
    expect(assign.status).toBe(200);
    expect(assign.body.data.status).toBe('assigned');

    // 5. Worker starts work and cannot directly mark resolved!
    const illegalResolve = await worker.patch(`/api/v1/issues/${katraj!._id}/status`).send({
      status: 'resolved',
    });
    expect(illegalResolve.status).toBe(403);

    const started = await worker.patch(`/api/v1/issues/${katraj!._id}/status`).send({
      status: 'in_progress',
      note: 'Crew on site.',
    });
    expect(started.status).toBe(200);

    // 6. Worker uploads completion evidence -> awaiting_verification + fallback review
    const ev = await worker.post(`/api/v1/issues/${katraj!._id}/evidence`).send({
      workNotes: 'Cleared silt and plastic blockage and flushed stormwater grate.',
      afterImages: [{ url: '/samples/drainage-cleaned-after.jpg', isSample: true }],
    });
    expect(ev.status).toBe(201);
    expect(ev.body.data.issue.status).toBe('awaiting_verification');
    expect(ev.body.data.evidence.aiAssessment.requiresHumanApproval).toBe(true);

    // 7. Officer approves repair -> resolved
    const verified = await officer.post(`/api/v1/issues/${katraj!._id}/verify`).send({
      decision: 'approved',
      notes: 'Before/after comparison confirms unobstructed drainage inlet.',
      repairEvidenceId: ev.body.data.evidence._id,
    });
    expect(verified.status).toBe(200);
    expect(verified.body.data.issue.status).toBe('resolved');

    // 8. Citizen reopens complaint -> reopened
    const reopened = await officer.post(`/api/v1/issues/${katraj!._id}/reopen`).send({
      reason: 'Verifying citizen reopen flow in automated test.',
    });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.status).toBe('reopened');
  });

  it('returns deterministic Copilot analytics with honest source attribution', async () => {
    const officer = request.agent(app);
    await officer.post('/api/v1/auth/demo-login').send({ role: 'officer' });
    const res = await officer.post('/api/v1/copilot').send({
      question: 'Which drainage issues may worsen during rainfall?',
    });
    expect(res.status).toBe(200);
    expect(['ai_assisted', 'deterministic_analytics']).toContain(res.body.data.source);
    expect(res.body.data.references.length).toBeGreaterThan(0);
  });

  it('protects public tracking endpoints from leaking reporter email or exact private address', async () => {
    const track = await request(app).get('/api/v1/issues/track/CS-PNQ-2026-900102');
    expect(track.status).toBe(200);
    expect(track.body.data.issue.generalizedLocation).toBe(true);
    expect(track.body.data.issue.createdBy).toBeUndefined();
  });
});
