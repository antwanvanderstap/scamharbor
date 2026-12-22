# Working on the look and feel

The site is plain HTML, CSS and JavaScript. There is nothing to build or install.

## Preview

Log in with `ssh jhonig@192.168.1.2`. The shared working copy is `/srv/sites/scamharbor`.
Open **http://192.168.1.2:8081** on the home network. Save a file, then refresh the browser.

## Which files control what

- `styles.css`: colors, fonts, spacing, layout (most design changes happen here)
- `*.html`: page structure and text (`index.html`, `about.html`, `reports.html`, ...)
- `brand/`, `images/`, `fonts/`, `favicon.svg`: logos, pictures, typefaces
- Leave `app.js`, `check.js`, `admin.js`, `iocs.js` and `supabase/` alone unless you
  know what you are changing. They talk to the live database.

Please do not submit test reports or use the admin page while previewing:
the preview uses the real database.

## Saving your work

    cd /srv/sites/scamharbor
    git checkout -b design        # first time only
    git add -A
    git commit -m "Describe what you changed"
    git push origin design

Antwan reviews the branch and publishes it to the live site.
