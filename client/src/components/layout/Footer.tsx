import React from "react";

/** Sits at the end of the page content (not fixed), so it never covers buttons. */
const Footer: React.FC = () => (
  <footer className="border-t px-4 py-4 text-xs text-muted-foreground md:px-6">
    © {new Date().getFullYear()} Visitor Management Pro
  </footer>
);

export default Footer;
