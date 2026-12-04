const toastRegion = document.createElement('div');
toastRegion.className = 'toast-region';
toastRegion.setAttribute('aria-live','polite');
document.body.append(toastRegion);
window.alert = function(message) {
  const toast = document.createElement('div');
  toast.className = /失败|错误|冲突|不能|无法|请|不足|未找到|暂不可/.test(message) ? 'app-toast error' : 'app-toast';
  toast.textContent = message;
  toastRegion.append(toast);
  requestAnimationFrame(()=>toast.classList.add('shown'));
  setTimeout(()=>{toast.classList.remove('shown');setTimeout(()=>toast.remove(),220)},3900);
};
const confirmDialog = document.createElement('dialog');
confirmDialog.className='app-dialog';
confirmDialog.innerHTML='<div class="dialog-inner"><h2>确认操作</h2><p id="dialogMessage"></p><div class="dialog-actions"><button type="button" id="dialogCancel">返回</button><button type="button" id="dialogConfirm">确认</button></div></div>';
document.body.append(confirmDialog);
function confirmAction(message) {
  return new Promise(resolve => {
    confirmDialog.querySelector('#dialogMessage').textContent=message;
    const yes=confirmDialog.querySelector('#dialogConfirm');
    const no=confirmDialog.querySelector('#dialogCancel');
    const close=(value)=>{confirmDialog.close();yes.removeEventListener('click',approve);no.removeEventListener('click',deny);confirmDialog.removeEventListener('cancel',escape);resolve(value)};
    const approve=()=>close(true), deny=()=>close(false), escape=(event)=>{event.preventDefault();close(false)};
    yes.addEventListener('click',approve);no.addEventListener('click',deny);confirmDialog.addEventListener('cancel',escape);
    confirmDialog.showModal();no.focus();
  });
}
