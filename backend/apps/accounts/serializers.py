from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

User = get_user_model()

# Roles a person may pick at self-registration. Admin is never self-assignable.
SELF_REGISTER_ROLES = ["student", "teacher", "researcher", "contributor"]


class UserSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "role", "institution", "preferred_language"]
        read_only_fields = ["id", "username", "role"]

    def get_role(self, obj):
        return "admin" if obj.is_superuser else obj.role


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    role = serializers.ChoiceField(choices=SELF_REGISTER_ROLES, default="student")

    class Meta:
        model = User
        fields = ["username", "email", "password", "first_name", "last_name", "role", "institution"]

    def validate(self, attrs):
        validate_password(attrs["password"], User(username=attrs.get("username"), email=attrs.get("email")))
        return attrs

    def create(self, validated):
        password = validated.pop("password")
        user = User(**validated)
        user.set_password(password)
        user.save()
        return user


class AdminUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "role", "institution", "is_active", "date_joined"]
        read_only_fields = ["id", "username", "date_joined"]
