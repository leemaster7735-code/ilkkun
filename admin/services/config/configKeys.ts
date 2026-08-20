export const CFG_PREFIX = 'ilkkun:cfg:';

export const DOC_ADMIN_SIDEBAR_INDEX = 'admin.sidebar.index';
export const DOC_ADMIN_SIDEBAR_GROUP_PREFIX = 'admin.sidebar.group:'; // + groupId
export const DOC_ADMIN_SIDEBAR_ITEM_PREFIX = 'admin.sidebar.item:'; // + itemId

export const DOC_MOBILE_DASHBOARD_INDEX = 'mobile.dashboard.index';
export const DOC_MOBILE_DASHBOARD_ITEM_PREFIX = 'mobile.dashboard.item:'; // + itemId

export const DOC_MOBILE_SIDEMENU_INDEX = 'mobile.sidemenu.index';
export const DOC_MOBILE_SIDEMENU_ITEM_PREFIX = 'mobile.sidemenu.item:'; // + itemId

export const DOC_BACKUP_LAST = 'backup.last';

export const lsKey = (docId: string) => `${CFG_PREFIX}${docId}`;
