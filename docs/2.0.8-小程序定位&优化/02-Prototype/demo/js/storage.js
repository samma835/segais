/** 本地存储：当前/上次选择小区（精简） */
const Store = {
  KEY_COMMUNITY: 'rental_demo_community',

  getCommunityId() {
    return localStorage.getItem(this.KEY_COMMUNITY);
  },

  /** 上次选择：与当前缓存小区相同（切换前仍保留） */
  getLastCommunityId() {
    return this.getCommunityId();
  },

  setCommunityId(id) {
    if (id) {
      localStorage.setItem(this.KEY_COMMUNITY, id);
    } else {
      localStorage.removeItem(this.KEY_COMMUNITY);
    }
  },

  getCommunity() {
    const id = this.getCommunityId();
    if (!id) return null;
    return typeof getCommunity === 'function' ? getCommunity(id) : null;
  },

  clearCommunity() {
    localStorage.removeItem(this.KEY_COMMUNITY);
  },
};
