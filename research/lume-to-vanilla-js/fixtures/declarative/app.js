const meterState = Lume.state({
  count: 2,
  message: '<ready> & data',
  increase() {
    meterState.count++;
    if (meterState.count > 4) { meterState.message = 'High'; }
    else { meterState.message = '<low> & data'; }
  },
  reset() {
    meterState.count = 2;
    meterState.message = '<ready> & data';
  }
});
Lume.bindDom(document.querySelector('#meter'), meterState, { handlers: [Lume.on('click')] });
