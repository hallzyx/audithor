import { Route, Routes } from 'react-router-dom';
import { AppLayout, SiteLayout } from './components/Layouts';
import { Hall } from './pages/Hall';
import { Home } from './pages/Home';
import { Methodology } from './pages/Methodology';
import { NotFound } from './pages/NotFound';
import { Verify } from './pages/Verify';
import { LegacyReportRedirect, Report } from './pages/report/Report';

/** SPA routes. */
export function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
      </Route>
      <Route element={<AppLayout />}>
        <Route path="/hall" element={<Hall />} />
        <Route path="/salon" element={<Hall />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/verificar" element={<Verify />} />
        <Route path="/methodology" element={<Methodology />} />
        <Route path="/metodologia" element={<Methodology />} />
        <Route path="/report/:hash" element={<Report />} />
        <Route path="/report/:hash/:view" element={<Report />} />
        <Route path="/informe/:hash" element={<LegacyReportRedirect />} />
        <Route path="/piedra/:hash" element={<LegacyReportRedirect />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
