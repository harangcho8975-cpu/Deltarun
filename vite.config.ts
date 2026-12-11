/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // 배포마다 바뀌는 번호: 그림·manifest 주소 뒤에 붙여 브라우저가 예전 파일을 쓰지 않게 한다
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
