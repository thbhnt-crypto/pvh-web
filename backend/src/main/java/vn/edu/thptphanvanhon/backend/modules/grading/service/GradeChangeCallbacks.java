package vn.edu.thptphanvanhon.backend.modules.grading.service;

import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.grading.entity.Score;

public interface GradeChangeCallbacks {
    void onScoreUpdatedAfterLock(Score score, UserPrincipal actor);
}
