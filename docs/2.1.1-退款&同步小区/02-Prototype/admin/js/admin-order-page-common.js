/** 租赁 / 外卖后台订单页共用 Vue mixin */

var AdminOrderPageMixin = {
  data: function () {
    return {
      allOrders: [],
      cur: 1,
      pageSize: 10,
      detailVisible: false,
      current: {},
      detailStops: [],
      timeline: [],
    };
  },
  computed: {
    filtered: function () {
      var self = this;
      return this.allOrders.filter(function (o) {
        if (self.filters.orderNo && o.orderNo.indexOf(self.filters.orderNo.trim()) === -1) return false;
        if (self.filters.communityId && o.communityId !== self.filters.communityId) return false;
        if (self.filters.status) {
          var statusKey = o.normalizedStatus || o.status;
          if (statusKey !== self.filters.status) return false;
        }
        if (self.filters.dateRange && self.filters.dateRange.length === 2) {
          var d = new Date(o.createdAt);
          var start = new Date(self.filters.dateRange[0] + ' 00:00:00');
          var end = new Date(self.filters.dateRange[1] + ' 23:59:59');
          if (d < start || d > end) return false;
        }
        return true;
      });
    },
    paged: function () {
      var start = (this.cur - 1) * this.pageSize;
      return this.filtered.slice(start, start + this.pageSize);
    },
    stats: function () {
      var ongoingStatuses = this.pageKind === 'takeout'
        ? ADMIN_TAKEOUT_ONGOING_STATUSES
        : ADMIN_ONGOING_STATUSES;
      var today = new Date();
      today.setHours(0, 0, 0, 0);
      var todayDone = 0;
      var todayAmount = 0;
      this.allOrders.forEach(function (o) {
        var done = o.status === 'completed' || o.status === 'COMPLETED';
        if (done && o.completedAt) {
          var cd = new Date(o.completedAt);
          if (cd >= today) {
            todayDone += 1;
            todayAmount += Number(o.displayAmount != null ? o.displayAmount : o.amount) || 0;
          }
        }
      });
      return {
        total: this.allOrders.length,
        ongoing: this.allOrders.filter(function (o) {
          return ongoingStatuses.indexOf(o.status) >= 0
            || ongoingStatuses.indexOf(o.normalizedStatus) >= 0;
        }).length,
        todayDone: todayDone,
        todayAmount: todayAmount,
      };
    },
    timelineReversed: function () {
      return this.timeline.slice().reverse();
    },
  },
  methods: {
    refresh: function () {
      if (typeof ensureAdminCOrderDemoData === 'function') ensureAdminCOrderDemoData();
      var loader = typeof this.loadOrders === 'function' ? this.loadOrders : getAdminCOrders;
      this.allOrders = loader();
      if (this.detailVisible && this.current.orderNo) this.syncDetail(this.current.orderNo);
    },
    resetSearch: function () {
      this.filters = Object.assign({}, this.filters, {
        orderNo: '',
        communityId: '',
        status: '',
        dateRange: null,
      });
      this.cur = 1;
    },
    formatTime: adminFormatTime,
    formatStopTime: function (ts) {
      if (!ts) return '—';
      if (typeof ts === 'number') return adminFormatTime(new Date(ts).toISOString());
      return adminFormatTime(ts);
    },
    maskPhone: adminMaskPhone,
    showStopProgress: adminOrderShowsStopProgress,
    showPaymentInfo: shouldShowPaymentInfo,
    payNo: getOrderPayNo,
    refundNo: getOrderRefundNo,
    payStatusLabel: typeof payStatusLabel === 'function' ? payStatusLabel : function () { return '—'; },
    refundStatusLabel: refundStatusLabel,
    canRefund: canAdminRefund,
    canCancel: canAdminForceCancel,
    refundBlockReason: adminRefundBlockReason,
    cancelBlockReason: adminForceCancelBlockReason,
    takeoutStatusFallback: function (status) {
      return typeof takeoutStatusDisplayLabel === 'function' ? takeoutStatusDisplayLabel(status) : '—';
    },
    syncDetail: function (orderNo) {
      var row = this.allOrders.find(function (o) { return o.orderNo === orderNo; });
      if (!row) return;
      this.current = normalizeAdminV2Order(Object.assign({}, enrichAdminOrder(row)));
      this.detailStops = getAdminOrderStops(this.current);
      this.timeline = buildAdminOrderTimeline(this.current);
    },
    openDetail: function (row) {
      this.syncDetail(row.orderNo);
      this.detailVisible = true;
    },
    closeDetail: function () {
      this.detailVisible = false;
      this.current = {};
      this.detailStops = [];
      this.timeline = [];
    },
    confirmRefund: function (row) {
      var self = this;
      this.$confirm('确认对该订单发起全额原路退款？订单状态不会改变。', '发起退款', { type: 'warning' })
        .then(function () {
          var res = adminRefundOrder(row.orderNo);
          if (!res.ok) {
            self.$message.error(res.message);
            return;
          }
          self.$message.success(res.message);
          self.refresh();
        }).catch(function () {});
    },
    confirmCancel: function (row) {
      var self = this;
      var departed = !!(row.departedAt || row.leftDepotAt
        || (row.wave && row.wave.waveStatus && row.wave.waveStatus !== 'pending'));
      var tip = '确认强制取消该订单？';
      if (isOrderPaidForAdmin(row)) {
        tip += ' 取消后不会自动退款，如需退款请另行发起。';
      }
      if (departed) {
        tip += ' 车辆若在途，将在返基站后释放波次并将车辆置为待命。';
      }
      this.$confirm(tip, '强制取消订单', { type: 'warning' })
        .then(function () {
          var res = adminForceCancelOrder(row.orderNo);
          if (!res.ok) {
            self.$message.error(res.message);
            return;
          }
          self.$message.success(res.message);
          self.refresh();
        }).catch(function () {});
    },
    openPrototypeIndex: function () {
      window.open('../index.html', '_blank');
    },
    openRentalOrders: function () {
      window.open('C端订单.html', '_blank');
    },
    openTakeoutOrders: function () {
      window.open('C端外卖订单.html', '_blank');
    },
    openDemo: function () {
      window.open('../demo/orders.html?biz=takeout', '_blank');
    },
  },
  mounted: function () {
    this.refresh();
    var orderNo = '';
    try {
      orderNo = new URLSearchParams(location.search).get('orderNo') || '';
    } catch (e) { /* ignore */ }
    if (orderNo) {
      var row = this.allOrders.find(function (o) { return o.orderNo === orderNo; });
      if (row) this.openDetail(row);
    }
    var self = this;
    setInterval(function () {
      if (self.detailVisible) self.refresh();
    }, 2000);
  },
};
