import React from "react";
import ReactDOM from "react-dom/client";
import "@/index.css";
import App from "@/App";

// Remove Emergent badge if it appears dynamically
const removeEmergentBadge = () => {
  // Remove by ID
  const badgeById = document.getElementById('emergent-badge');
  if (badgeById) {
    badgeById.remove();
  }
  
  // Remove by href containing emergent
  const badgesByHref = document.querySelectorAll('a[href*="emergent"], a[href*="emergent.sh"]');
  badgesByHref.forEach(badge => badge.remove());
  
  // Remove by data attribute
  const badgesByData = document.querySelectorAll('[data-emergent-badge], .emergent-badge');
  badgesByData.forEach(badge => badge.remove());
  
  // Remove any element with "Made with Emergent" text
  const allLinks = document.querySelectorAll('a');
  allLinks.forEach(link => {
    if (link.textContent && link.textContent.includes('Made with Emergent')) {
      link.remove();
    }
  });
};

// Remove immediately
removeEmergentBadge();

// Remove on DOMContentLoaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', removeEmergentBadge);
} else {
  removeEmergentBadge();
}

// Remove periodically in case it's added dynamically
setInterval(removeEmergentBadge, 1000);

// Remove when new elements are added to DOM
const observer = new MutationObserver(() => {
  removeEmergentBadge();
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
