/* Local interaction layer for the captured login view. No upstream authentication. */
(() => {
  if (!location.pathname.startsWith('/app')) return;
  const form = document.querySelector('form');
  const password = document.querySelector('input[type="password"]');
  document.querySelector('.dlib-input-password-icon')?.addEventListener('click', () => {
    password.type = password.type === 'password' ? 'text' : 'password';
  });
  form?.addEventListener('submit', event => event.preventDefault());
  const explain = (event) => {
    event.preventDefault();
    let box = document.querySelector('#local-service-message');
    if (!box) {
      box = document.createElement('div');
      box.id = 'local-service-message';
      box.setAttribute('role', 'status');
      Object.assign(box.style, {background: '#fff', color: '#333', padding: '12px', borderRadius: '8px', marginTop: '16px', fontSize: '14px'});
      form.append(box);
    }
    box.textContent = 'Bản dựng cục bộ chưa kết nối tài khoản DLib / HCMEDU SSO. Thông tin nhập không được gửi đến hệ thống gốc.';
  };
  form?.querySelectorAll('button').forEach(button => button.addEventListener('click', explain));
})();
