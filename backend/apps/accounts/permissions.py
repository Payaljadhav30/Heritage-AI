"""Role-based permission classes. Enforced in the backend, not only the UI."""
from rest_framework.permissions import SAFE_METHODS, BasePermission

ADMIN = "admin"
STUDENT_LIKE = {"student", "teacher", "admin"}
RESEARCHER_LIKE = {"researcher", "admin"}
CONTRIBUTOR_LIKE = {"student", "teacher", "contributor", "admin"}


def role_of(user):
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return ADMIN
    return user.role


def is_admin(user):
    return role_of(user) == ADMIN


class IsAdminRole(BasePermission):
    message = "Administrator role required."

    def has_permission(self, request, view):
        return is_admin(request.user)


class IsAdminOrReadOnly(BasePermission):
    message = "Administrator role required to modify this resource."

    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or is_admin(request.user)


class IsStudentOrAbove(BasePermission):
    """Students, teachers and admins (learning features)."""

    message = "A student, teacher or admin account is required."

    def has_permission(self, request, view):
        return role_of(request.user) in STUDENT_LIKE


class IsTeacherOrAdmin(BasePermission):
    message = "A teacher or admin account is required."

    def has_permission(self, request, view):
        return role_of(request.user) in {"teacher", ADMIN}


class IsResearcherOrAdmin(BasePermission):
    message = "A researcher or admin account is required."

    def has_permission(self, request, view):
        return role_of(request.user) in RESEARCHER_LIKE


class CanContribute(BasePermission):
    message = "A student, teacher, contributor or admin account is required to contribute."

    def has_permission(self, request, view):
        return role_of(request.user) in CONTRIBUTOR_LIKE
