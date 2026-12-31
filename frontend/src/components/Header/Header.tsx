import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '@/hooks/useAuth';
import styles from './Header.module.css'

function Header() {
  const { user, loading, login, logout } = useAuth();

  const [loggingIn, setLoggingIn] = useState(false);

  const handleGoogleSuccess = async (credentialResponse: { credential?: string }) => {
    if (!credentialResponse.credential) return;
    setLoggingIn(true);
    try {
      await login(credentialResponse.credential);
    } catch (error) {
      console.error('로그인 실패:', error);
      alert('로그인에 실패했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
      setLoggingIn(false);
    }
  };

  return (
    <header className={styles.header}>
      <Link to="/" className={styles.logo}>
        <h2>리딤이</h2>
      </Link>
      <div className={styles.userArea}>
        {loading ? null : user ? (
          <>
            <span className={styles.userName}>
              {user.nickname || user.email}
            </span>
            <button onClick={logout} className={styles.logoutBtn}>
              로그아웃
            </button>
          </>
        ) : loggingIn ? (
          <span className={styles.userName}>로그인 중...</span>
        ) : (
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => console.error('Google login failed')}
            size="medium"
          />
        )}
      </div>
    </header>
  );
}

export default Header
