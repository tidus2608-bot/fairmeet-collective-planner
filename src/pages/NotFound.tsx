import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface">
      <div className="text-center">
        <h1 className="mb-4 text-display-medium text-on-surface">404</h1>
        <p className="mb-6 text-title-large text-on-surface-variant">Oops! Page not found</p>
        <a href="/" className="state-layer focus-ring inline-flex h-10 items-center rounded-full bg-primary px-6 text-label-large text-on-primary">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
