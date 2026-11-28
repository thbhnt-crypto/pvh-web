import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PVH_BASE_URL || 'http://127.0.0.1:5173';

export default defineConfig({
  testDir: './e2e',
  testMatch: [
    'pvh-journey.spec.ts',
    'pvh-m3.spec.ts',
    'pvh-m4.spec.ts',
    'pvh-full.spec.ts',
    'pvh-m6-crud.spec.ts',
    'pvh-m6-pages.spec.ts',
    'pvh-demo.spec.ts',
    'pvh-m6-postmerge.spec.ts',
    'pvh-vong2.spec.ts',
    'pvh-m7-excel.spec.ts',
    'pvh-mai-assistant.spec.ts',
    'pvh-m8-sodaubai.spec.ts',
    'pvh-m8-kythi.spec.ts',
    'pvh-m10-tuyensinh.spec.ts',
    'pvh-m10-ketchuyen.spec.ts',
    'pvh-m9-yte.spec.ts',
    'pvh-m9-khoanthu.spec.ts',
    'pvh-m9-csvc.spec.ts',
    'pvh-m9-thongbao.spec.ts',
    'pvh-m11-kiemtralai.spec.ts',
    'pvh-m11-totnghiep.spec.ts',
    'pvh-m12-vanhanh-a.spec.ts',
    'pvh-m12-vanhanh-b.spec.ts',
    'pvh-nt6-demo-videos.spec.ts',
    'pvh-m13-taikhoan.spec.ts',
    'pvh-demo-all-roles-login.spec.ts',
    'pvh-demo-m9-m13-videos.spec.ts',
  ],
  timeout: 180000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL,
    channel: 'msedge',
    trace: 'retain-on-failure',
    video: process.env.PVH_RECORD_VIDEO === '1' ? 'on' : 'off',
    headless: true,
    launchOptions: { args: ['--disable-gpu'] },
  },
  projects: [
    {
      name: 'msedge-desktop',
      use: {
        ...devices['Desktop Edge'],
        channel: 'msedge',
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'chrome-desktop',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
