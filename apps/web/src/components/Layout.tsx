import { Link, NavLink, Outlet } from "react-router-dom";
import { useLogout, useMe } from "../auth";
import { useTheme } from "../theme";

export function Layout() {
  const { data: me } = useMe();
  const logout = useLogout();
  const { theme, toggle: toggleTheme } = useTheme();

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="header">
        <div className="container header__inner">
          <Link to="/" className="logo">
            <span aria-hidden="true">🏅</span> MedalHang
          </Link>
          <nav aria-label="Main">
            <ul className="nav">
              <li>
                <NavLink to="/" end>
                  Races
                </NavLink>
              </li>
              {me && (
                <li>
                  <NavLink to="/season">My season</NavLink>
                </li>
              )}
              {me?.role === "admin" && (
                <li>
                  <NavLink to="/races/new">Add race</NavLink>
                </li>
              )}
              {me ? (
                <li className="nav__user">
                  <span>{me.displayName}</span>
                  <button type="button" className="btn btn--ghost" onClick={() => logout.mutate()}>
                    Log out
                  </button>
                </li>
              ) : (
                <>
                  <li>
                    <NavLink to="/login">Log in</NavLink>
                  </li>
                  <li>
                    <NavLink to="/register" className="btn">
                      Sign up
                    </NavLink>
                  </li>
                </>
              )}
              <li>
                <button
                  type="button"
                  className="btn btn--ghost theme-toggle"
                  aria-label="Dark mode"
                  aria-pressed={theme === "dark"}
                  title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  onClick={toggleTheme}
                >
                  <span aria-hidden="true">{theme === "dark" ? "☀️" : "🌙"}</span>
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" className="container main">
        <Outlet />
      </main>
    </>
  );
}
