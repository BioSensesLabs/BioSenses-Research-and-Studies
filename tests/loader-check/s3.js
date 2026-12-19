LOG.push('s3 runs, #late exists=' + !!document.getElementById('late') + ', css applied=' + (getComputedStyle(document.getElementById('late')).color));
window.addEventListener('load', { handleEvent: function () { LOG.push('s3 load object listener'); } });
