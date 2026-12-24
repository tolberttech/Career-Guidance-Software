# Career Guide Liberia

A free website that helps students and young people in Liberia explore careers, schools, training,
scholarships and jobs. It suggests careers from a person's interests, school subjects, strengths and goals.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is nothing else to install.

```sh
npm start        # opens on http://localhost:3000
npm test         # runs the automated tests
```

### Make yourself the manager

1. Make an account on the website.
2. On the server, run `npm run set-role -- 0886123456 admin` (use your own phone number or email).
3. Open **My page → Manage the site** to add scholarships, internships and jobs, and to choose mentors.

## What is in it

| Part | Address |
|---|---|
| Career quiz: interests, strengths, subjects, goals | `/quiz` |
| Career profiles: daily work, skills, education, pay | `/careers` |
| Universities, colleges, vocational schools | `/schools` |
| Scholarships, internships, free training, jobs | `/opportunities` |
| CV help, CV builder, Word download | `/cv` |
| Advice, and questions answered by mentors | `/advice` |
| Search by word, field, subject or county | `/search` |
| Account, saved items, results, CV | `/me` |

## Before you launch: check the content

- **Pay figures are estimates.** No official pay list by job was found, so the ranges in `data/careers.js`
  are broad editorial guesses, and the pages say so. Only the teacher figures and the two facts on `/pay` have
  a source. Have someone who knows the local job market review them.
- **Listings were researched on 24 December 2026** from web search results. The original pages could not all be
  opened. Confirm dates, courses and links with each organisation. Some schools have no source, and say so.
- **Listings go out of date.** Someone should review them every month in **Manage the site**.
- **Mentors read messages from young people, some of them children.** Check who they are before you add them.
  The site ships with no mentors, so choose at least one before you advertise the mentor section.

To change content, edit the files in `data/`. Scholarships and internships are copied into the database
the first time the site starts. After that, change them on the website, not in the file.

## Put it online

```sh
docker build -t career-guide .
docker run -d -p 3000:3000 -v career-data:/data -e TRUST_PROXY=1 career-guide
```

Put it behind a web server that provides HTTPS (such as Caddy or nginx) and passes on the `Host` header.
Sign-in and offline use need HTTPS.

| Setting | Meaning |
|---|---|
| `PORT` | Port to listen on (3000) |
| `DATA_DIR` | Folder for the database (`var`). **Back this folder up.** |
| `NODE_ENV=production` | Turns on HTTPS-only cookies |
| `COOKIE_SECURE` | `1` or `0`, to override that |
| `TRUST_PROXY=1` | Read the visitor's address from the proxy. Only set this if a proxy is in front |

It runs as one process with one database file, so run only one copy.

## How it works

- **Low-cost phones and slow internet.** Pages are built on the server and work with JavaScript turned off.
  There are no photos, web fonts or trackers. Pages are compressed, and a test fails if one passes 8 KB.
  A service worker keeps public pages for offline reading, and `/offline` saves the whole guide.
- **Public pages are the same for everyone**, so they can be stored safely. Private pages are sent with
  `no-store`. Quiz answers travel in the web address, so the quiz needs no account.
- **Security.** Passwords use scrypt. Sessions are random tokens, stored hashed. Forms carry anti-forgery
  tokens, sign-in attempts are limited, output is escaped, and a strict content security policy is set.
- **No SMS or email service is needed.** People get a recovery code when they sign up.
- **Mentor safety.** Phone numbers, emails and links are blocked in questions and answers, there are no private
  chats, and nothing is shared publicly unless the person who asked agreed.
