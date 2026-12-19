window.LOG = window.LOG || [];
LOG.push('s1 runs, state=' + document.readyState + ', #a exists=' + !!document.getElementById('a') + ', #late exists=' + !!document.getElementById('late'));
document.addEventListener('DOMContentLoaded', function () { LOG.push('s1 doc ready, state=' + document.readyState); });
window.addEventListener('DOMContentLoaded', function () { LOG.push('s1 win ready, state=' + document.readyState); });
window.addEventListener('load', function () { LOG.push('s1 load, state=' + document.readyState); });
var tmp = function () { LOG.push('REMOVED LISTENER RAN'); };
document.addEventListener('DOMContentLoaded', tmp); document.removeEventListener('DOMContentLoaded', tmp);
document.getElementById('a').addEventListener('click', function () { LOG.push('click works'); });
