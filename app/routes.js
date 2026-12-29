//
// For guidance on how to create routes see:
// https://prototype-kit.service.gov.uk/docs/create-routes
//
// Each journey has its own routes file in the app/routes/ folder.
// Add new journeys there — do not add routes directly to this file.
//

const govukPrototypeKit = require('govuk-prototype-kit');
const router = govukPrototypeKit.requests.setupRouter();
const fs = require('fs');
const path = require('path');

function getContextQuery(req) {
    const params = new URLSearchParams();

    if (req.query.fromSearch) {
        params.set('fromSearch', req.query.fromSearch);
    }

    if (req.query.fromHolding) {
        params.set('fromHolding', req.query.fromHolding);
    }

    if (req.query.earTag) {
        params.set('fromEarTag', req.query.earTag);
    }

    const queryString = params.toString();

    return queryString
        ? '?' + queryString
        : '';
}


// Shared read-only data (see app/data/reference-data.js). It's added to
// req.session.data as non-enumerable properties, which the session store
// skips when saving, so it never bloats users' session files. Views get it
// through `data` as usual.
const referenceData = require('./data/reference-data.js');

router.use(function(req, res, next) {
    if (req.session && req.session.data) {
        Object.entries(referenceData).forEach(([key, value]) => {
            Object.defineProperty(req.session.data, key, {
                value,
                enumerable: false,
                writable: true,
                configurable: true
            });

            if (res.locals.data) {
                res.locals.data[key] = value;
            }
        });
    }

    next();
});


// Add middleware to include common values on all pages
router.use(function(req, res, next) {

    if (req.query.cleardata === 'true') {
        return req.session.destroy(function(err) {
            if (err) {
                return next(err);
            }

            return res.redirect(req.path);
        });
    }

    res.locals.query = req.query;
    res.locals.host = req.headers.host;
    res.locals.currentPath = req.path;


    // Keeps the user's wider journey context when moving
    // between pages within the same record.
    res.locals.contextQuery = getContextQuery(req);

    next();
});
//Add middleware to include radio redirects, This is taken from
//https://github.com/abbott567/radio-button-redirect/tree/master
router.use((req, res, next) => {
   const obj = Object.keys(req.body).length ? req.body : req.query;
     for (const k in obj) {
       const v = obj[k];
       // Repeated or nested names give lists and objects, not text
       if (typeof v === 'string' && v.includes('~')) {
         const parts = v.split('~');
         const href = parts[1];
         // Only pages in this prototype, such as "/page" or "./page", so a link
         // cannot send anyone to another website
         if (/^\.{0,2}\/(?!\/)[^\\\x00-\x1f]*$/.test(href)) {
           req.session.data[k] = parts[0];
           return res.redirect(href);
         }
       }
     }
     next();
})


//include all routes files from the routes folder.
//
const journeysPath = path.join(__dirname, 'routes');

function loadRouteFile(router, routePath, label) {
    try {
        console.log(`[routes] Loading ${label}`);
        router.use(require(routePath));
    } catch (err) {
        console.error(`[routes] Failed to load ${label}:`, err.message);
    }
}

function loadRoutesFromFolder(router, folderPath, basePath = folderPath) {
    fs.readdirSync(folderPath)
        .sort()
        .forEach(item => {
            const itemPath = path.join(folderPath, item);
            const stats = fs.statSync(itemPath);

            if (stats.isDirectory()) {
                loadRoutesFromFolder(router, itemPath, basePath);
                return;
            }

            if (stats.isFile() && item.endsWith('.js')) {
                const label = path.relative(basePath, itemPath);
                loadRouteFile(router, itemPath, label);
            }
        });
}

loadRoutesFromFolder(router, journeysPath);


module.exports = router
