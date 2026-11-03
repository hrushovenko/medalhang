import { Link, NavLink, Outlet } from "react-router-dom";
import { useLogout, useMe } from "../auth";

export function Layout() {
  const { data: me } = useMe();
  const logout = useLogout();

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
