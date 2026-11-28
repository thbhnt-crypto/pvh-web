import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { ParentMeetingPage } from './ParentMeetingPage';

export const ParentMeetingRoutes: React.FC = () => (
  <Routes>
    <Route index element={<ParentMeetingPage />} />
    <Route path="*" element={<ParentMeetingPage />} />
  </Routes>
);
