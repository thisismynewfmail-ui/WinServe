// ==========================================================================
//  WinServe — Client-side JavaScript
//  Reads site configuration injected by the server and populates the page.
// ==========================================================================

(function () {
    'use strict';

    const config = window.__SITE_CONFIG__ || {};

    // ── Populate site content from config ──────────────────────────────────

    function populateSite() {
        setText('nav-logo', config.organizationName);
        setText('hero-title', config.tagline);
        setText('hero-description', config.description);
        setText('footer-org-name', config.organizationName);
        setText('footer-description', config.description);
        setText('footer-copyright-name', config.organizationName);
        setText('footer-year', new Date().getFullYear());

        if (config.contactEmail) {
            setText('footer-email', config.contactEmail);
        }
        if (config.phone) {
            setText('footer-phone', config.phone);
        }
        if (config.address) {
            setText('footer-address', config.address);
        }

        // Update page title
        document.title = 'Donate — ' + (config.organizationName || 'WinServe');

        buildSocialLinks();
        buildDonationAmounts();
    }

    function setText(id, text) {
        var el = document.getElementById(id);
        if (el && text !== undefined && text !== null && text !== '') {
            el.textContent = text;
        }
    }

    // ── Social Links ───────────────────────────────────────────────────────

    function buildSocialLinks() {
        var container = document.getElementById('social-links');
        if (!container || !config.socialLinks) return;

        container.innerHTML = '';

        var platforms = {
            twitter:   { label: 'X',  prefix: 'https://twitter.com/' },
            facebook:  { label: 'FB', prefix: 'https://facebook.com/' },
            instagram: { label: 'IG', prefix: 'https://instagram.com/' },
            github:    { label: 'GH', prefix: 'https://github.com/' }
        };

        Object.keys(platforms).forEach(function (key) {
            var value = config.socialLinks[key];
            if (!value) return;

            var url = value.startsWith('http') ? value : platforms[key].prefix + value;
            var a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = platforms[key].label;
            a.title = key.charAt(0).toUpperCase() + key.slice(1);
            container.appendChild(a);
        });
    }

    // ── Donation Amounts ───────────────────────────────────────────────────

    var selectedAmount = null;

    function getCurrencySymbol(code) {
        var symbols = { USD: '$', EUR: '\u20AC', GBP: '\u00A3', CAD: 'C$', AUD: 'A$', JPY: '\u00A5' };
        return symbols[code] || '$';
    }

    function buildDonationAmounts() {
        var grid = document.getElementById('amount-grid');
        if (!grid) return;

        grid.innerHTML = '';

        var amounts = config.donationAmounts || [10, 25, 50, 100, 250, 500];
        var sym = getCurrencySymbol(config.currency);

        // Set currency symbol in custom input
        var symEl = document.getElementById('currency-symbol');
        if (symEl) symEl.textContent = sym;

        amounts.forEach(function (amount) {
            var btn = document.createElement('button');
            btn.className = 'amount-btn';
            btn.type = 'button';
            btn.textContent = sym + amount;
            btn.dataset.amount = amount;
            btn.addEventListener('click', function () {
                selectAmount(amount, btn);
            });
            grid.appendChild(btn);
        });

        // Custom amount button
        if (config.customAmountEnabled !== false) {
            var customBtn = document.createElement('button');
            customBtn.className = 'amount-btn custom-btn';
            customBtn.type = 'button';
            customBtn.textContent = 'Custom';
            customBtn.addEventListener('click', function () {
                selectCustom(customBtn);
            });
            grid.appendChild(customBtn);
        }

        // Default: select first amount
        if (amounts.length > 0) {
            var firstBtn = grid.querySelector('.amount-btn');
            if (firstBtn) selectAmount(amounts[0], firstBtn);
        }
    }

    function selectAmount(amount, btn) {
        selectedAmount = amount;

        // Clear all active states
        document.querySelectorAll('.amount-btn').forEach(function (b) {
            b.classList.remove('active');
        });
        btn.classList.add('active');

        // Hide custom input
        var wrapper = document.getElementById('custom-amount-wrapper');
        if (wrapper) wrapper.style.display = 'none';

        updateDonateButton();
    }

    function selectCustom(btn) {
        document.querySelectorAll('.amount-btn').forEach(function (b) {
            b.classList.remove('active');
        });
        btn.classList.add('active');

        var wrapper = document.getElementById('custom-amount-wrapper');
        if (wrapper) wrapper.style.display = 'block';

        var input = document.getElementById('custom-amount');
        if (input) {
            input.focus();
            input.addEventListener('input', function () {
                selectedAmount = parseFloat(input.value) || 0;
                updateDonateButton();
            });
        }

        selectedAmount = 0;
        updateDonateButton();
    }

    function updateDonateButton() {
        var btnText = document.getElementById('donate-btn-amount');
        if (!btnText) return;
        var sym = getCurrencySymbol(config.currency);

        if (selectedAmount && selectedAmount > 0) {
            btnText.textContent = sym + selectedAmount;
        } else {
            btnText.textContent = '';
        }
    }

    // ── Donate Button Handler ──────────────────────────────────────────────

    function handleDonate() {
        var btn = document.getElementById('donate-btn');
        if (!btn) return;

        btn.addEventListener('click', function (e) {
            e.preventDefault();

            if (!selectedAmount || selectedAmount <= 0) {
                alert('Please select or enter a donation amount.');
                return;
            }

            var name = document.getElementById('donor-name').value.trim();
            var email = document.getElementById('donor-email').value.trim();

            if (!name) {
                alert('Please enter your name.');
                document.getElementById('donor-name').focus();
                return;
            }

            if (!email || !email.includes('@')) {
                alert('Please enter a valid email address.');
                document.getElementById('donor-email').focus();
                return;
            }

            // PayPal redirect
            if (config.paypalEmail && config.paypalEmail !== 'donate@yourdomain.com') {
                var paypalUrl = 'https://www.paypal.com/cgi-bin/webscr?cmd=_donations'
                    + '&business=' + encodeURIComponent(config.paypalEmail)
                    + '&amount=' + selectedAmount
                    + '&currency_code=' + (config.currency || 'USD')
                    + '&item_name=' + encodeURIComponent('Donation to ' + (config.organizationName || 'WinServe'));

                window.open(paypalUrl, '_blank');
                showSuccess();
                return;
            }

            // Fallback: show success message
            showSuccess();
        });
    }

    function showSuccess() {
        // Create modal overlay
        var overlay = document.createElement('div');
        overlay.className = 'modal-overlay active';

        var modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML =
            '<h2>Thank You!</h2>' +
            '<p>Your generosity makes a real difference. We appreciate your support of <strong>' +
            getCurrencySymbol(config.currency) + selectedAmount + '</strong>.</p>' +
            '<button class="btn btn-primary" id="modal-close">Close</button>';

        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', function (e) {
            if (e.target === overlay || e.target.id === 'modal-close') {
                overlay.remove();
            }
        });
    }

    // ── Navbar Scroll Effect ───────────────────────────────────────────────

    function initNavbar() {
        var navbar = document.querySelector('.navbar');
        var toggle = document.getElementById('nav-toggle');
        var links = document.querySelector('.nav-links');

        window.addEventListener('scroll', function () {
            if (window.scrollY > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
        });

        if (toggle && links) {
            toggle.addEventListener('click', function () {
                links.classList.toggle('open');
            });

            // Close mobile menu on link click
            links.querySelectorAll('a').forEach(function (a) {
                a.addEventListener('click', function () {
                    links.classList.remove('open');
                });
            });
        }
    }

    // ── Impact Counter Animation ───────────────────────────────────────────

    function initCounters() {
        var counters = document.querySelectorAll('.impact-number');
        var observed = false;

        function animateCounters() {
            counters.forEach(function (el) {
                var target = parseInt(el.dataset.count, 10);
                var duration = 2000;
                var start = 0;
                var startTime = null;

                function step(timestamp) {
                    if (!startTime) startTime = timestamp;
                    var progress = Math.min((timestamp - startTime) / duration, 1);
                    var eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
                    var current = Math.floor(eased * target);

                    el.textContent = current.toLocaleString();

                    if (progress < 1) {
                        requestAnimationFrame(step);
                    } else {
                        el.textContent = target.toLocaleString();
                    }
                }

                requestAnimationFrame(step);
            });
        }

        // Use IntersectionObserver to trigger animation when visible
        if ('IntersectionObserver' in window) {
            var observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting && !observed) {
                        observed = true;
                        animateCounters();
                        observer.disconnect();
                    }
                });
            }, { threshold: 0.3 });

            var impact = document.getElementById('impact');
            if (impact) observer.observe(impact);
        } else {
            animateCounters();
        }
    }

    // ── Smooth scroll for anchor links ─────────────────────────────────────

    function initSmoothScroll() {
        document.querySelectorAll('a[href^="#"]').forEach(function (a) {
            a.addEventListener('click', function (e) {
                var target = document.querySelector(a.getAttribute('href'));
                if (target) {
                    e.preventDefault();
                    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            });
        });
    }

    // ── Initialize ─────────────────────────────────────────────────────────

    document.addEventListener('DOMContentLoaded', function () {
        populateSite();
        initNavbar();
        initCounters();
        initSmoothScroll();
        handleDonate();
    });
})();
