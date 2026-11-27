import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { StudentProfileListPage } from './StudentProfileListPage';
import { StudentProfileDetailPage } from './StudentProfileDetailPage';
import { StaffProfileListPage } from './StaffProfileListPage';
import { StaffProfileDetailPage } from './StaffProfileDetailPage';

export const StudentProfileRoutes: React.FC = () => (
  <Routes>
    <Route index element={<StudentProfileListPage />} />
    <Route path=":id" element={<StudentProfileDetailPage />} />
  </Routes>
);

export const StaffProfileRoutes: React.FC = () => (
  <Routes>
    <Route index element={<StaffProfileListPage />} />
    <Route path=":userId" element={<StaffProfileDetailPage />} />
  </Routes>
);
