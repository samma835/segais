/** 平面点管理 Demo 数据与逻辑 */
var FLAT_COMMUNITIES = [
  { id: 'c1', name: '阳光花园' },
  { id: 'c2', name: '翠苑一区' },
  { id: 'c3', name: '星河湾' },
];

var FLAT_STORAGE_KEY = 'demo_flat_points_v2';

function seedFlatPoints() {
  return [
    { id: 'fp1', code: 'FP-C1-001', name: '中心花园东门', communityId: 'c1', communityName: '阳光花园', coordinates: '{"lat":30.275,"lng":120.156}', description: '小区主入口东侧', source: 'synced', enabled: true, manuallyEdited: false, syncedAt: '2026-06-28 10:00', updatedAt: '2026-06-28 10:00' },
    { id: 'fp2', code: 'FP-C1-002', name: '5栋北侧快递柜', communityId: 'c1', communityName: '阳光花园', coordinates: '{"lat":30.276,"lng":120.157}', description: '', source: 'synced', enabled: true, manuallyEdited: false, syncedAt: '2026-06-28 10:00', updatedAt: '2026-06-28 10:00' },
    { id: 'fp3', code: 'FP-C1-003', name: '会所门口', communityId: 'c1', communityName: '阳光花园', coordinates: '{}', description: '已停用示范', source: 'manual', enabled: false, manuallyEdited: true, syncedAt: null, updatedAt: '2026-06-25 14:20' },
    { id: 'fp4', code: 'FP-C2-001', name: '翠苑北门', communityId: 'c2', communityName: '翠苑一区', coordinates: '{"lat":30.278,"lng":120.148}', description: '', source: 'manual', enabled: true, manuallyEdited: false, syncedAt: null, updatedAt: '2026-06-20 09:00' },
  ];
}

function loadFlatPoints() {
  try {
    var raw = localStorage.getItem(FLAT_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  var seed = seedFlatPoints();
  localStorage.setItem(FLAT_STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

function saveFlatPoints(list) {
  localStorage.setItem(FLAT_STORAGE_KEY, JSON.stringify(list));
}

function fmtNow() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

new Vue({
  el: '#app',
  data: function () {
    return {
      communities: FLAT_COMMUNITIES,
      list: loadFlatPoints(),
      s: { communityId: 'c1', name: '', code: '', enabled: null },
      cur: 1,
      pageSize: 10,
      dlgVisible: false,
      form: { id: '', code: '', name: '', communityId: 'c1', coordinates: '', description: '', enabled: true },
    };
  },
  computed: {
    filtered: function () {
      var self = this;
      return this.list.filter(function (row) {
        if (self.s.communityId && row.communityId !== self.s.communityId) return false;
        if (self.s.enabled !== null && self.s.enabled !== '' && row.enabled !== self.s.enabled) return false;
        if (self.s.name && row.name.toLowerCase().indexOf(self.s.name.toLowerCase()) < 0) return false;
        if (self.s.code && row.code.toLowerCase().indexOf(self.s.code.toLowerCase()) < 0) return false;
        return true;
      });
    },
    paged: function () {
      var start = (this.cur - 1) * this.pageSize;
      return this.filtered.slice(start, start + this.pageSize);
    },
  },
  methods: {
    load: function () {
      this.list = loadFlatPoints();
      this.$message.success('已刷新');
    },
    resetSearch: function () {
      this.s = { communityId: 'c1', name: '', code: '', enabled: null };
      this.cur = 1;
    },
    openCreate: function () {
      this.form = { id: '', code: '', name: '', communityId: this.s.communityId || 'c1', coordinates: '', description: '', enabled: true };
      this.dlgVisible = true;
    },
    openEdit: function (row) {
      this.form = JSON.parse(JSON.stringify(row));
      this.dlgVisible = true;
    },
    resetForm: function () {
      this.form = { id: '', code: '', name: '', communityId: 'c1', coordinates: '', description: '', enabled: true };
    },
    commName: function (id) {
      var c = this.communities.find(function (x) { return x.id === id; });
      return c ? c.name : id;
    },
    saveForm: function () {
      if (!this.form.code || !this.form.name || !this.form.communityId) {
        this.$message.warning('请填写编号、名称和小区');
        return;
      }
      var now = fmtNow();
      if (this.form.id) {
        var idx = this.list.findIndex(function (x) { return x.id === this.form.id; }.bind(this));
        if (idx >= 0) {
          var old = this.list[idx];
          this.list[idx] = Object.assign({}, old, {
            name: this.form.name,
            coordinates: this.form.coordinates,
            description: this.form.description,
            enabled: this.form.enabled,
            manuallyEdited: true,
            updatedAt: now,
          });
        }
      } else {
        var dup = this.list.some(function (x) {
          return x.communityId === this.form.communityId && x.code === this.form.code;
        }.bind(this));
        if (dup) {
          this.$message.error('同小区下编号已存在');
          return;
        }
        this.list.push({
          id: 'fp_' + Date.now(),
          code: this.form.code,
          name: this.form.name,
          communityId: this.form.communityId,
          communityName: this.commName(this.form.communityId),
          coordinates: this.form.coordinates || '{}',
          description: this.form.description || '',
          source: 'manual',
          enabled: this.form.enabled,
          manuallyEdited: false,
          syncedAt: null,
          updatedAt: now,
        });
      }
      saveFlatPoints(this.list);
      this.dlgVisible = false;
      this.$message.success('保存成功');
    },
    toggleEnabled: function (row) {
      var self = this;
      var action = row.enabled ? '禁用' : '启用';
      this.$confirm('确认' + action + '「' + row.name + '」？', '提示', { type: 'warning' }).then(function () {
        row.enabled = !row.enabled;
        row.updatedAt = fmtNow();
        saveFlatPoints(self.list);
        self.$message.success(action + '成功');
      }).catch(function () {});
    },
    doSync: function () {
      var self = this;
      if (!this.s.communityId) {
        this.$message.warning('请先选择小区');
        return;
      }
      this.$confirm('将从三方拉取「' + this.commName(this.s.communityId) + '」的平面点，<strong>仅新增</strong>本地不存在的编号。继续？', '拉取同步', { type: 'info', dangerouslyUseHTMLString: true }).then(function () {
        var mockRemote = [
          { code: 'FP-C1-001', name: '中心花园东门（同步更新）', coordinates: '{"lat":30.2751,"lng":120.1561}', description: '同步刷新' },
          { code: 'FP-C1-004', name: '游泳池侧门', coordinates: '{"lat":30.274,"lng":120.155}', description: '新增' },
        ];
        if (self.s.communityId !== 'c1') {
          mockRemote = [{ code: 'FP-C2-SYNC', name: '同步演示点', coordinates: '{}', description: '' }];
        }
        var created = 0, skipped = 0;
        mockRemote.forEach(function (remote) {
          var existing = self.list.find(function (x) { return x.communityId === self.s.communityId && x.code === remote.code; });
          if (existing) {
            skipped++;
            return;
          }
          self.list.push({
            id: 'fp_sync_' + remote.code,
            code: remote.code,
            name: remote.name,
            communityId: self.s.communityId,
            communityName: self.commName(self.s.communityId),
            coordinates: remote.coordinates,
            description: remote.description || '',
            source: 'synced',
            enabled: true,
            manuallyEdited: false,
            syncedAt: fmtNow(),
            updatedAt: fmtNow(),
          });
          created++;
        });
        saveFlatPoints(self.list);
        self.$message.success('同步完成：新增 ' + created + '、跳过 ' + skipped);
      }).catch(function () {});
    },
  },
});
