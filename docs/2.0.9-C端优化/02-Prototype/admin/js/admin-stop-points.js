/** 停靠点管理 Demo（PC 后台） */
new Vue({
  el: '#app',
  data: function () {
    return {
      communities: STOP_POINT_COMMUNITIES,
      list: loadStopPoints(),
      s: { communityId: 'c1', name: '', code: '', enabled: null },
      cur: 1,
      pageSize: 10,
      dlgVisible: false,
      form: { id: '', code: '', name: '', communityId: 'c1', coordinates: '', description: '', imageUrl: '', imageUpdatedAt: '', enabled: true },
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
      this.list = loadStopPoints();
      this.$message.success('已刷新');
    },
    resetSearch: function () {
      this.s = { communityId: 'c1', name: '', code: '', enabled: null };
      this.cur = 1;
    },
    openCreate: function () {
      this.form = { id: '', code: '', name: '', communityId: this.s.communityId || 'c1', coordinates: '', description: '', imageUrl: '', imageUpdatedAt: '', enabled: true };
      this.dlgVisible = true;
    },
    openEdit: function (row) {
      this.form = JSON.parse(JSON.stringify(row));
      this.dlgVisible = true;
    },
    resetForm: function () {
      this.form = { id: '', code: '', name: '', communityId: 'c1', coordinates: '', description: '', imageUrl: '', imageUpdatedAt: '', enabled: true };
    },
    pickImageFile: function () {
      var input = this.$refs.imageFileInput;
      if (input) input.click();
    },
    onImageFileSelected: function (e) {
      var raw = e.target && e.target.files && e.target.files[0];
      if (!raw) return;
      var allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowed.indexOf(raw.type) < 0) {
        this.$message.error('仅支持 jpg、png、webp 格式');
        e.target.value = '';
        return;
      }
      if (raw.size > 2 * 1024 * 1024) {
        this.$message.error('图片大小不能超过 2MB');
        e.target.value = '';
        return;
      }
      var self = this;
      var reader = new FileReader();
      reader.onload = function (ev) {
        self.form.imageUrl = ev.target.result;
        self.form.imageUpdatedAt = fmtStopPointNow();
      };
      reader.readAsDataURL(raw);
      e.target.value = '';
    },
    removeImage: function () {
      this.form.imageUrl = '';
      this.form.imageUpdatedAt = '';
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
      var now = fmtStopPointNow();
      if (this.form.id) {
        var idx = this.list.findIndex(function (x) { return x.id === this.form.id; }.bind(this));
        if (idx >= 0) {
          var old = this.list[idx];
          this.list[idx] = Object.assign({}, old, {
            name: this.form.name,
            coordinates: this.form.coordinates,
            description: this.form.description,
            imageUrl: this.form.imageUrl || '',
            imageUpdatedAt: this.form.imageUrl ? (this.form.imageUpdatedAt || now) : '',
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
          id: 'sp_' + Date.now(),
          code: this.form.code,
          name: this.form.name,
          communityId: this.form.communityId,
          communityName: this.commName(this.form.communityId),
          coordinates: this.form.coordinates || '{}',
          description: this.form.description || '',
          imageUrl: this.form.imageUrl || '',
          imageUpdatedAt: this.form.imageUrl ? (this.form.imageUpdatedAt || now) : '',
          source: 'manual',
          enabled: this.form.enabled,
          manuallyEdited: false,
          syncedAt: null,
          updatedAt: now,
        });
      }
      saveStopPoints(this.list);
      this.dlgVisible = false;
      this.$message.success('保存成功');
    },
    toggleEnabled: function (row) {
      var self = this;
      var action = row.enabled ? '禁用' : '启用';
      this.$confirm('确认' + action + '「' + row.name + '」？', '提示', { type: 'warning' }).then(function () {
        row.enabled = !row.enabled;
        row.updatedAt = fmtStopPointNow();
        saveStopPoints(self.list);
        self.$message.success(action + '成功');
      }).catch(function () {});
    },
    doSync: function () {
      var self = this;
      if (!this.s.communityId) {
        this.$message.warning('请先选择小区');
        return;
      }
      this.$confirm('将从三方拉取「' + this.commName(this.s.communityId) + '」的停靠点，<strong>仅新增</strong>本地不存在的编号。继续？', '拉取同步', { type: 'info', dangerouslyUseHTMLString: true }).then(function () {
        var mockRemote = [
          { code: 'SP-C1-001', name: '中心花园东门（同步名）', coordinates: '{"lat":30.2751,"lng":120.1561}', description: '同步跳过' },
          { code: 'SP-C1-004', name: '游泳池侧门', coordinates: '{"lat":30.274,"lng":120.155}', description: '新增' },
        ];
        if (self.s.communityId !== 'c1') {
          mockRemote = [{ code: 'SP-C2-SYNC', name: '同步演示点', coordinates: '{}', description: '' }];
        }
        var created = 0, skipped = 0;
        mockRemote.forEach(function (remote) {
          var existing = self.list.find(function (x) { return x.communityId === self.s.communityId && x.code === remote.code; });
          if (existing) {
            skipped++;
            return;
          }
          self.list.push({
            id: 'sp_sync_' + remote.code,
            code: remote.code,
            name: remote.name,
            communityId: self.s.communityId,
            communityName: self.commName(self.s.communityId),
            coordinates: remote.coordinates,
            description: remote.description || '',
            imageUrl: '',
            source: 'synced',
            enabled: true,
            manuallyEdited: false,
            syncedAt: fmtStopPointNow(),
            updatedAt: fmtStopPointNow(),
          });
          created++;
        });
        saveStopPoints(self.list);
        self.$message.success('同步完成：新增 ' + created + '、跳过 ' + skipped);
      }).catch(function () {});
    },
  },
});
