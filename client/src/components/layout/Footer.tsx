import React from "react";

/** Sits at the end of the page content (not fixed), so it never covers buttons on small screens. */
const Footer: React.FC = () => (
  <footer className="border-t bg-card px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm text-muted-foreground md:px-6">
    © {new Date().getFullYear()} Visitor Management Pro
  </footer>
);

export default Footer;
