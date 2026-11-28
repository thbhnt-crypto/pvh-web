import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { YearRolloverPage } from './YearRolloverPage';

export const YearRolloverRoutes: React.FC = () => (
  <Routes>
    <Route index element={<YearRolloverPage />} />
  </Routes>
);

export default YearRolloverRoutes;
