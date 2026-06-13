/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'PingFang SC',
          'Microsoft YaHei',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -12px rgba(15, 23, 42, 0.12)',
        glow: '0 0 28px -8px rgba(124, 58, 237, 0.5)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pop: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        blob: {
          '0%, 100%': { transform: 'translate(0, 0) scale(1)' },
          '50%': { transform: 'translate(36px, -28px) scale(1.1)' },
        },
        // 新议题到达时的脉冲光环（只动 box-shadow，不残留 transform）
        arrive: {
          '0%': { boxShadow: '0 0 0 0 rgba(139, 92, 246, 0.55)' },
          '70%': { boxShadow: '0 0 0 12px rgba(139, 92, 246, 0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(139, 92, 246, 0)' },
        },
        // 登录页装饰浮动
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
      animation: {
        // fill-mode 用 backwards：动画结束后不残留 transform，
        // 否则容器会成为 fixed 元素（拖拽浮层/弹窗）的包含块导致错位
        'fade-up': 'fade-up 0.35s ease backwards',
        pop: 'pop 0.18s ease backwards',
        blob: 'blob 14s ease-in-out infinite',
        arrive: 'arrive 2s ease-out 3',
        float: 'float 7s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
