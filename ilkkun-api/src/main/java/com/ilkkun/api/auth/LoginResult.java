package com.ilkkun.api.auth;

public record LoginResult(String accessToken, UserDto user) {}
