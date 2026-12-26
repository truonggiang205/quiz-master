import { test, expect } from '@playwright/test';
import { STORAGE_PATHS, TEST_USERS } from '../../utils/constants';
import { ApiHelper } from '../../utils/api-helper';
import { uniqueEmail } from '../../utils/test-data';

test.describe('Cửa sổ xác nhận trong ứng dụng', () => {
  test.describe('Admin', () => {
    test.use({ storageState: STORAGE_PATHS.ADMIN });

    test('TC-DLG-001: Admin đặt lại mật khẩu bằng cửa sổ nhập, hủy thì không đổi gì', async ({ page }) => {
      // Tài khoản riêng: đổi mật khẩu của tài khoản dùng chung sẽ làm hỏng phiên của các test khác
      const email = uniqueEmail('reset');
      const api = await ApiHelper.create();
      const registered = await api.post('/auth/register', { name: 'Học sinh đặt lại', email, password: 'Password@123', role: 'STUDENT' });
      const verified = await api.post('/auth/verify-otp', { email, otp: registered.body?.data?.devOtp });
      expect(verified.status, JSON.stringify([registered.body, verified.body])).toBeLessThan(300);

      await page.goto('/admin/users');
      await page.getByLabel('Tìm theo tên hoặc email').fill(email);
      const row = page.locator('tr').filter({ hasText: email });
      const dialog = page.getByRole('dialog');

      await row.getByTitle('Đặt lại mật khẩu').click();
      await dialog.getByLabel('Mật khẩu mới').fill('KhongDuocLuu1');
      await dialog.getByRole('button', { name: 'Hủy bỏ' }).click();
      await expect(dialog).toBeHidden();
      expect((await api.login(email, 'KhongDuocLuu1')).status).toBe(401);

      await row.getByTitle('Đặt lại mật khẩu').click();
      await expect(dialog.getByLabel('Mật khẩu mới')).toHaveValue('');
      await dialog.getByLabel('Mật khẩu mới').fill('MatKhauMoi1');
      await dialog.getByRole('button', { name: 'Đặt lại' }).click();
      await expect(page.getByText('Đã đặt lại mật khẩu thành công')).toBeVisible();
      expect((await api.login(email, 'MatKhauMoi1')).status).toBeLessThan(300);
    });

    test('TC-DLG-004: Admin tạo tài khoản, đăng nhập được ngay mà không cần mã email', async ({ page }) => {
      const email = uniqueEmail('created');
      const api = await ApiHelper.create();
      const dialog = page.getByRole('dialog');
      const submit = dialog.getByRole('button', { name: 'Tạo tài khoản' });

      await page.goto('/admin/users');
      await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
      await dialog.getByLabel('Họ tên').fill('Giáo viên mới');
      await dialog.getByLabel('Email').fill(TEST_USERS.TEACHER.email);
      await dialog.getByLabel('Mật khẩu').fill('MatKhau1');
      await dialog.getByLabel('Vai trò').selectOption('TEACHER');
      await submit.click();
      await expect(page.getByText('Email này đã được đăng ký tài khoản')).toBeVisible();

      await dialog.getByLabel('Email').fill(email);
      await submit.click();
      await expect(dialog).toBeHidden();
      await page.getByLabel('Tìm theo tên hoặc email').fill(email);
      await expect(page.locator('tr').filter({ hasText: email })).toContainText('TEACHER');
      expect((await api.login(email, 'MatKhau1')).status).toBeLessThan(300);
    });
  });

  test.describe('Giáo viên', () => {
    test.use({ storageState: STORAGE_PATHS.TEACHER });

    test('TC-DLG-002: Khôi phục bản nháp đề thi hoặc bỏ qua', async ({ page }) => {
      const title = `Bản nháp ${Date.now()}`;
      await page.goto('/teacher/quizzes/create');
      await page.getByLabel('Tiêu đề bài kiểm tra').fill(title);
      await expect(page.getByText('Có thay đổi chưa lưu')).toBeVisible();

      const dialog = page.getByRole('alertdialog', { name: 'Khôi phục bản nháp?' });
      page.on('dialog', (nativeDialog) => nativeDialog.accept()); // cảnh báo rời trang của trình duyệt
      await page.reload();
      await dialog.getByRole('button', { name: 'Bỏ qua' }).click();
      await expect(page.getByLabel('Tiêu đề bài kiểm tra')).toHaveValue('');

      await page.reload();
      await dialog.getByRole('button', { name: 'Khôi phục' }).click();
      await expect(page.getByLabel('Tiêu đề bài kiểm tra')).toHaveValue(title);
    });

    test('TC-DLG-003: Esc chỉ đóng cửa sổ xác nhận, không đóng chi tiết buổi học bên dưới', async ({ page }) => {
      const api = await ApiHelper.create();
      await api.login(TEST_USERS.TEACHER.email, TEST_USERS.TEACHER.password);
      const classroom = await api.post('/classrooms', { name: `E2E Hộp thoại ${Date.now()}`, subject: 'Toán', isPrivate: false });
      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const title = `Buổi hộp thoại ${Date.now()}`;
      const lesson = await api.post('/teacher/schedule', { classId: classroom.body?.data?.id, title, date, startTime: '05:00', endTime: '05:30' });
      expect(lesson.status, JSON.stringify(lesson.body)).toBe(201);

      await page.goto('/teacher/schedule');
      await page.getByText(title).first().click();
      const detail = page.getByRole('dialog');
      await detail.getByRole('button', { name: /Xóa/ }).click();
      const confirm = page.getByRole('alertdialog', { name: 'Xóa buổi học' });
      await expect(confirm).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(confirm).toBeHidden();
      await expect(detail).toBeVisible();

      await detail.getByRole('button', { name: /Xóa/ }).click();
      await confirm.getByRole('button', { name: 'Xóa', exact: true }).click();
      await expect(detail).toBeHidden();
      await expect(page.getByText(title)).toHaveCount(0);
    });
  });
});
