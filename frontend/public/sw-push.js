/* Service worker для Web Push уведомлений */
self.addEventListener('push', function (event) {
  let data = { title: 'Мои финансы', body: '' };
  try {
    if (event.data) {
      const json = event.data.json();
      data.title = json.title || data.title;
      data.body = json.body || '';
    }
  } catch (_) {
    if (event.data) data.body = event.data.text();
  }
  const options = {
    body: data.body,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: 'myfinances-notification',
    renotify: true,
    requireInteraction: false,
  };
  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        if (clientList[i].url.indexOf(self.registration.scope) !== -1 && 'focus' in clientList[i]) {
          return clientList[i].focus();
        }
      }
      if (clients.openWindow) return clients.openWindow('/dashboard');
    })
  );
});
