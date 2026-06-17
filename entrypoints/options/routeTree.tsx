import { createRootRoute, createRoute } from '@tanstack/react-router';
import Shell from './Shell';
import AkunPage from './routes/akun';
import ImporPage from './routes/impor';
import PengaturanPage from './routes/pengaturan';

const rootRoute = createRootRoute({ component: Shell });
const akunRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: AkunPage });
const imporRoute = createRoute({ getParentRoute: () => rootRoute, path: '/impor', component: ImporPage });
const pengaturanRoute = createRoute({ getParentRoute: () => rootRoute, path: '/pengaturan', component: PengaturanPage });

export const routeTree = rootRoute.addChildren([akunRoute, imporRoute, pengaturanRoute]);
