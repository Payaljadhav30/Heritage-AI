from django.contrib.auth import get_user_model
from rest_framework import generics, permissions, viewsets

from .permissions import IsAdminRole
from .serializers import AdminUserSerializer, RegisterSerializer, UserSerializer

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "anon"


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class AdminUserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.order_by("id")
    serializer_class = AdminUserSerializer
    permission_classes = [IsAdminRole]
    search_fields = ["username", "email"]
    filterset_fields = ["role", "is_active"]
    http_method_names = ["get", "patch", "head", "options"]
