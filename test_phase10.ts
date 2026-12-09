import http from 'http';
import { startServer } from './server/index';
import { db } from './server/db/database';

const TEST_PORT = 8096;
let server: http.Server;
let adminToken = '';
let bobToken = '';
let bobId = '';

async function runPhase10Tests() {
  console.log('=== STARTING PHASE 10 AUTOMATED TEST SUITE (E-APPROVALS & KANBAN TASKS) ===');
  server = await startServer(TEST_PORT);

  const baseUrl = `http://127.0.0.1:${TEST_PORT}`;

  try {
    // [1] Login as Admin & provision test staff
    console.log('\n[1] Authenticating Admin & Staff...');
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'Server@123456' }),
    });
    const adminData = await adminLoginRes.json();
    adminToken = adminData.token;
    console.log('Admin login status:', adminLoginRes.status, 'OK');

    const bobUsername = `staff_p10_${Date.now()}`;
    const createBobRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: bobUsername,
        password: 'ClientPassword@123',
        full_name: 'Bob Phase 10 Staff',
        role: 'CLIENT',
        department: 'Operations',
      }),
    });
    const bobCreated = await createBobRes.json();
    bobId = bobCreated.user.id;

    const bobLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: bobUsername, password: 'ClientPassword@123' }),
    });
    const bobData = await bobLoginRes.json();
    bobToken = bobData.token;
    console.log('Staff login status:', bobLoginRes.status, 'User:', bobUsername);

    // [2] Testing Internal E-Approval & Proposal Workflow
    console.log('\n[2] Testing Internal E-Approval & Proposal Workflow...');
    const submitRes = await fetch(`${baseUrl}/api/approvals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({
        title: 'Xin cấp màn hình 4K cho nhân viên',
        category: 'EQUIPMENT',
        content: 'Cần màn hình phụ độ phân giải cao phục vụ thiết kế giao diện và giám sát hệ thống.',
        priority: 'URGENT',
      }),
    });
    const submitData = await submitRes.json();
    console.log('Submit Approval status:', submitRes.status, 'ID:', submitData.approvalId);
    if (submitRes.status !== 201) throw new Error('Submit approval failed');
    const approvalId = submitData.approvalId;

    // Bob tries to approve own proposal (Expect 403 Forbidden)
    const bobSelfApproveRes = await fetch(`${baseUrl}/api/approvals/${approvalId}/decide`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ status: 'APPROVED' }),
    });
    console.log('Client self-approve status (Expect 403):', bobSelfApproveRes.status);
    if (bobSelfApproveRes.status !== 403) throw new Error('Expected 403 for Client approval action');

    // Admin approves proposal
    const adminApproveRes = await fetch(`${baseUrl}/api/approvals/${approvalId}/decide`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'APPROVED',
        feedback: 'Đã duyệt cấp thiết bị. Liên hệ IT nhận màn hình vào sáng thứ 2.',
      }),
    });
    console.log('Admin approve status:', adminApproveRes.status);
    if (adminApproveRes.status !== 200) throw new Error('Admin approval decision failed');

    // Verify Bob received an in-app notification
    const bobNotifs = await (await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    })).json();
    const approvalNotif = bobNotifs.notifications?.find((n: any) => n.link_id === approvalId);
    console.log('Bob approval notification received:', !!approvalNotif, 'Title:', approvalNotif?.title);
    if (!approvalNotif) throw new Error('Bob did not receive notification about approval');

    // [3] Testing Agile Project Tasks & Kanban Board
    console.log('\n[3] Testing Agile Project Tasks & Kanban Board...');
    const createTaskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Triển khai kiểm tra định kỳ tường lửa SSH',
        description: 'Rà soát danh sách câu lệnh bị chặn và tối ưu thuật toán AI Security Guard.',
        priority: 'HIGH',
        assignee_id: bobId,
        due_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    });
    const taskData = await createTaskRes.json();
    console.log('Create Task status:', createTaskRes.status, 'Task ID:', taskData.taskId);
    if (createTaskRes.status !== 201) throw new Error('Create task failed');
    const taskId = taskData.taskId;

    // Verify Bob received task assignment notification
    const bobTaskNotifs = await (await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    })).json();
    const taskNotif = bobTaskNotifs.notifications?.find((n: any) => n.link_id === taskId);
    console.log('Bob task assignment notification received:', !!taskNotif, 'Title:', taskNotif?.title);
    if (!taskNotif) throw new Error('Bob did not receive notification about task assignment');

    // List tasks and verify initial status is TODO
    const getTasksRes = await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const tasksList = (await getTasksRes.json()).tasks;
    const createdTask = tasksList.find((t: any) => t.id === taskId);
    console.log('Task initial status:', createdTask?.status);
    if (createdTask?.status !== 'TODO') throw new Error('Task initial status should be TODO');

    // Move task to IN_PROGRESS
    const moveInProgressRes = await fetch(`${baseUrl}/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });
    console.log('Move to IN_PROGRESS status:', moveInProgressRes.status);
    if (moveInProgressRes.status !== 200) throw new Error('Move to IN_PROGRESS failed');

    // Move task to DONE
    const moveDoneRes = await fetch(`${baseUrl}/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobToken}`,
      },
      body: JSON.stringify({ status: 'DONE' }),
    });
    console.log('Move to DONE status:', moveDoneRes.status);
    if (moveDoneRes.status !== 200) throw new Error('Move to DONE failed');

    // Verify completed_at
    const recheckTasks = (await (await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    })).json()).tasks;
    const doneTask = recheckTasks.find((t: any) => t.id === taskId);
    console.log('Done task completed_at exists:', !!doneTask?.completed_at);
    if (!doneTask?.completed_at) throw new Error('Task completed_at was not populated');

    // Clean up task
    const deleteTaskRes = await fetch(`${baseUrl}/api/tasks/${taskId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    console.log('Delete task status:', deleteTaskRes.status);
    if (deleteTaskRes.status !== 200) throw new Error('Delete task failed');

    console.log('\n=== ALL PHASE 10 TESTS PASSED PERFECTLY (100%)! ===');
  } finally {
    server.close();
  }
}

runPhase10Tests().catch((err) => {
  console.error('Phase 10 Test Failure:', err);
  if (server) server.close();
  process.exit(1);
});

