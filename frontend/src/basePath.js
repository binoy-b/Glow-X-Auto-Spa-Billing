const billingPrefix = '/billing';

export const APP_BASE_PATH =
  window.location.pathname === billingPrefix || window.location.pathname.startsWith(`${billingPrefix}/`)
    ? billingPrefix
    : '';
