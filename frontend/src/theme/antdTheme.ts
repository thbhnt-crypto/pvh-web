import type { ThemeConfig } from 'antd';

export const pvhTheme: ThemeConfig = {
  token: {
    colorPrimary: '#173B5B', // Brand Navy
    colorInfo: '#0B57D0',    // Brand Blue
    colorSuccess: '#0E9F6E',
    colorWarning: '#F59E0B',
    colorError: '#E02424',
    colorTextBase: '#18344F',
    colorBgBase: '#FFFFFF',
    fontFamily: `'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`,
    borderRadius: 4,
    wireframe: false,
  },
  components: {
    Button: {
      controlHeight: 38,
      borderRadius: 4,
      fontWeight: 500,
    },
    Menu: {
      itemSelectedColor: '#173B5B',
      itemHoverColor: '#0B57D0',
      activeBarBorderWidth: 2,
    },
    Card: {
      headerFontSize: 16,
    },
    Table: {
      headerBg: '#F3F5F8',
      headerColor: '#173B5B',
    },
  },
};
