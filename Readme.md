
Hello! Welcome to my app 'Notely!' Thank you for taking your time to check it out!


├── login.html   ~ Login html page for the first ‘login’ prompt screen
├── signup.html   ~ Create account html page, redirect through the login.html
├── index.html        ~ The homescreen page right after users log in
├── notebook.html       ~ The notebook screen where users can type/edit text
├── trash.html         ~ Trash page accessible through the index.html (homescreen)
├── app.js                 ~ Frontend logic (home, editor autosave, trash ect)
├── login.js             ~ login page js
├── auth.js          ~ js to support authentication
├── index.js          ~ connecting notes to api 
├── styles.css     ~ Styling and layout control for the entire site 
├── users.js           ~ js for users and info 
├── requireauth.js       ~ auth functionality and support 
├── package-lock.js            
├── package.json
├── .env              ~ connection to database (local and cloud based options)
└──  git ignore          


To run the app locally, please follow these simple instructions. Please note this app has functionality for both a local DB using MongoDB Compass,
but it also is setup to work with the cloud version of MongoDB (access is through my personal log in) 
For the sake of the assignemnt, I have set up a local DB as well!

How to access my DB (MongoDB Compass)

 1- Install (only if you don’t already have it)
macOS (Homebrew):
 brew install --cask mongodb-compass

 2- Start Compass
Mac: Finder → Applications → MongoDB Compass (or run open -a "MongoDB Compass").
Windows: Start menu → MongoDB Compass.

3- Connect to your local database
In the “Connect to Host” / “New Connection” screen, paste this in the URI box (match your .env DB name):
mongodb://127.0.0.1:27017/notely

4 - Click Connect! And youre all set!
You can now see information for 'Notes' from users, as well as their log in information (logged when a user makes a new account)


To run the Note Taking App locally, install Node 18+, npm, and MongoDB; clone/download the project; create a .env in the root with MONGO_URI=mongodb://127.0.0.1:27017/notesdb, JWT_SECRET=<long-random-string>, and PORT=5500; start Mongo (mkdir -p mongo-data && mongod --dbpath ./mongo-data --bind_ip 127.0.0.1 --port 27017); then in a new terminal run npm install and npm start (API at http://127.0.0.1:5500/api). 
This .env is accessible through the git push I made, and I have also attached a .zip file containing all the files, just in case (handed in 
through the circuitstream assignment tab, for this midterm assignment)

Serve the frontend (e.g., VS Code Live Server) and ensure your index.html sets window.__API_BASE__ = "http://127.0.0.1:5500/api";. Auth endpoints: POST /api/auth/register and POST /api/auth/login accept { "email": string, "password": string } and return { "token": string, "user": { "id": string, "email": string } }. Optional debug: GET /api/auth/_me (requires JWT) returns { "ok": true, "user": { "id": string } }. 

Notes endpoints (all require Authorization: Bearer <JWT> and JSON): GET /api/notes?search=<q>&includeDeleted=true|false → 200 with an array of notes; GET /api/notes/:id → a single note or 404 { "message": "Note not found" }; 

POST /api/notes with { "title": string, "content"?: string (HTML), "cover"?: string, "paper"?: "lined"|"graph"|"dot" } → 201 with the created note; PUT /api/notes/:id with any subset of those fields → 200 updated note; DELETE /api/notes/:id (soft delete) → { "ok": true, "trashed": true, "id": string }; DELETE /api/notes/:id?hard=true (hard delete) → { "ok": true, "hardDeleted": true }; POST /api/notes/:id/restore → { "ok": true, "restored": true, "id": string }. 

Validation & errors: malformed input returns 400 { "errors": [ { "msg": "...", "path": "field" } ] }; missing/expired JWT returns 401 { "message": "Invalid or expired token" }; unknown resources return 404 { "message": "Not found" }. 

Developer tips: the frontend stores the JWT in localStorage under noteapp_token; always send Content-Type: application/json; avoid loading app.js more than once and keep a single #createModal in the DOM to prevent duplicate event handlers; note content is saved as HTML from a contenteditable editor; CORS is enabled for /api/* in development; contributions should keep request/response shapes stable and update this documentation when APIs change.
