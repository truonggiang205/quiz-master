import { test, expect } from '@playwright/test';
import { ApiHelper } from '../../utils/api-helper';
import { STORAGE_PATHS, TEST_CONFIG, TEST_USERS } from '../../utils/constants';

test.describe('Student Module — Link Account Consent', () => {
  test('Hồ sơ chỉ được liên kết sau khi học sinh đồng ý trên giao diện', async ({ browser }) => {
    // Tài khoản riêng, để không đổi quan hệ giáo viên của tài khoản dùng chung
    const email = `e2e-link-${Date.now()}@quizmaster.test`;
    const password = 'Password@123';
    const studentApi = await ApiHelper.create();
    const registered = await studentApi.post('/auth/register', { name: 'Học Sinh Liên Kết', email, password, role: 'STUDENT' });
    await studentApi.post('/auth/verify-otp', { email, otp: registered.body.data.devOtp });

    const teacherApi = await ApiHelper.create();
    await teacherApi.login(TEST_USERS.TEACHER.email, TEST_USERS.TEACHER.password);
    const profile = await teacherApi.post('/teacher/students', { fullName: 'Hồ Sơ Cần Liên Kết' });
    const profileUrl = `/teacher/students/${profile.body.data.id}`;

    const teacherContext = await browser.newContext({ storageState: STORAGE_PATHS.TEACHER });
    const teacherPage = await teacherContext.newPage();
    await teacherPage.goto(profileUrl);
    await teacherPage.getByRole('button', { name: 'Liên kết tài khoản' }).click();
    await teacherPage.getByLabel('Email hoặc ID tài khoản học sinh').fill(email);
    await teacherPage.getByRole('button', { name: 'Gửi yêu cầu' }).click();
    await expect(teacherPage.getByText('Đang chờ học sinh đồng ý liên kết tài khoản')).toBeVisible();

    const studentContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const studentPage = await studentContext.newPage();
    await studentPage.goto('/login');
    await studentPage.locator('input[type="email"]').first().fill(email);
    await studentPage.locator('input[type="password"]').first().fill(password);
    await studentPage.locator('button[type="submit"]').first().click();
    await expect(studentPage).toHaveURL(/\/student\/dashboard/, { timeout: 15000 });

    const notifications = await studentPage.request.get(`${TEST_CONFIG.API_URL}/notifications`, {
      headers: { Authorization: `Bearer ${await studentPage.evaluate(() => localStorage.getItem('quizmaster_auth_token'))}` },
    });
    const invite = (await notifications.json()).data.find((n: any) => n.actionUrl?.includes(profile.body.data.id));
    await studentPage.goto(invite.actionUrl);
    await expect(studentPage.getByText('Hồ Sơ Cần Liên Kết')).toBeVisible();

    // Mở trang chưa phải là đồng ý
    await teacherPage.reload();
    await expect(teacherPage.getByText('Đang chờ học sinh đồng ý liên kết tài khoản')).toBeVisible();

    await studentPage.getByRole('button', { name: 'Đồng ý' }).click();
    await expect(studentPage.getByText('Đã ghi nhận')).toBeVisible();
    await teacherPage.reload();
    await expect(teacherPage.getByText('ĐÃ LIÊN KẾT TÀI KHOẢN')).toBeVisible();

    await teacherContext.close();
    await studentContext.close();
  });
});
