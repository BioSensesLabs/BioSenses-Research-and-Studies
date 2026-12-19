LOG.push('s2 runs, state=' + document.readyState + ', #late exists=' + !!document.getElementById('late'));
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { LOG.push('s2 mount, state=' + document.readyState); }); else LOG.push('s2 mount immediately');
document.addEventListener('DOMContentLoaded', function () { throw new Error('boom in listener'); });
document.addEventListener('DOMContentLoaded', function () { LOG.push('s2 after throwing listener'); });
