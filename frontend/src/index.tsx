import ReactDOM from 'react-dom';
import { Helmet, HelmetProvider } from 'react-helmet-async';
import { BrowserRouter } from 'react-router-dom';
import ScrollTop from 'src/hooks/useScrollTop';

import 'nprogress/nprogress.css';
import { Provider } from 'react-redux';
import store from 'src/store';
import App from 'src/App';
import { SidebarProvider } from 'src/contexts/SidebarContext';
import { TitleProvider } from 'src/contexts/TitleContext';
import * as serviceWorker from 'src/serviceWorker';
import { AuthProvider } from 'src/contexts/JWTAuthContext';
import {
  sentryDsn,
  sentryEnvironment,
  sentryRelease,
  zendeskKey
} from './config';
import { ZendeskProvider } from 'react-use-zendesk';
import * as Sentry from '@sentry/react';
import i18n from './i18n/i18n';
import { setLocale } from 'yup';

if (i18n.language === 'vi') {
  setLocale({
    mixed: {
      required: 'Trường này là bắt buộc',
      notType: 'Giá trị không hợp lệ'
    },
    string: {
      min: 'Vui lòng nhập ít nhất ${min} ký tự',
      max: 'Vui lòng nhập tối đa ${max} ký tự',
      email: 'Địa chỉ email không hợp lệ',
      url: 'Đường dẫn không hợp lệ'
    },
    number: {
      min: 'Giá trị phải từ ${min} trở lên',
      max: 'Giá trị không được vượt quá ${max}',
      integer: 'Vui lòng nhập số nguyên',
      positive: 'Giá trị phải lớn hơn 0'
    }
  });
}

Sentry.init({
  dsn: sentryDsn,
  environment: sentryEnvironment,
  release: sentryRelease,
  tracesSampleRate: 0.1,
  integrations: [Sentry.browserTracingIntegration()]
});

ReactDOM.render(
  <HelmetProvider>
    <Helmet>
      <meta name="robots" content="noindex, nofollow" />
    </Helmet>
    <Provider store={store}>
      <SidebarProvider>
        <TitleProvider>
          <BrowserRouter>
            <ScrollTop />
            <ZendeskProvider apiKey={zendeskKey}>
              <AuthProvider>
                <Sentry.ErrorBoundary
                  fallback={<div>{i18n.t('images_add_task_failure')}</div>}
                >
                  <App />
                </Sentry.ErrorBoundary>
              </AuthProvider>
            </ZendeskProvider>
          </BrowserRouter>
        </TitleProvider>
      </SidebarProvider>
    </Provider>
  </HelmetProvider>,
  document.getElementById('root')
);

serviceWorker.unregister();
