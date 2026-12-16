package com.redeeme.backend.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * AI 자동 수집 전용 API(/api/ai/**) 인증 필터.
 * X-AI-Key 헤더가 서버의 AI_BOT_KEY와 같으면 ROLE_AI 권한을 세팅한다.
 * 키가 설정되지 않은 서버에서는 아무도 통과하지 못한다.
 */
@Component
public class AiKeyFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-AI-Key";

    private final byte[] botKey;

    public AiKeyFilter(@Value("${ai.bot-key:}") String botKey) {
        this.botKey = botKey.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/ai/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String key = request.getHeader(HEADER);

        if (botKey.length > 0 && key != null
                && MessageDigest.isEqual(botKey, key.getBytes(StandardCharsets.UTF_8))) {
            UsernamePasswordAuthenticationToken auth =
                    new UsernamePasswordAuthenticationToken(
                            "AI", null, List.of(new SimpleGrantedAuthority("ROLE_AI")));
            SecurityContextHolder.getContext().setAuthentication(auth);
        }

        filterChain.doFilter(request, response);
    }
}
