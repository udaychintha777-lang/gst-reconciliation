(() => {
  const closesAt = Date.parse('2027-01-01T00:00:00+05:30');
  const toolPath = '/tools/gstr-9-9c.html';
  if (Date.now() >= closesAt || document.getElementById('gst-annual-campaign')) return;

  const banner = document.createElement('aside');
  banner.id = 'gst-annual-campaign';
  banner.setAttribute('aria-label', 'Free GST annual return preparation');
  const inner = document.createElement('div');
  const copy = document.createElement('p');
  const title = document.createElement('strong');
  title.textContent = 'Free GSTR-9 & GSTR-9C Preparation Tool';
  const detail = document.createElement('span');
  detail.textContent = 'FY 2025–26 · Reconcile GST records, prepare drafts and download Excel and PDF workings.';
  copy.append(title, detail);

  const link = document.createElement('a');
  const onTool = location.pathname === toolPath;
  link.href = onTool ? '#workspace' : toolPath;
  link.textContent = onTool ? 'Go to preparation workspace →' : 'Open free preparation tool →';
  inner.append(copy, link);
  banner.append(inner);
  document.body.prepend(banner);

  // Also expire a banner in a tab that stays open through the end of the campaign.
  function expireWhenDue() {
    const remaining = closesAt - Date.now();
    if (remaining <= 0) banner.remove();
    else setTimeout(expireWhenDue, Math.min(remaining, 2147483647));
  }
  expireWhenDue();
})();

