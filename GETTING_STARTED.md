# Base Stack

## Purpose

This repository is a base stack for building an application
(ie a starting point)

It has supabase, nextjs, clerk authentication, and other stuff

## Features

supabase https://supabase.com/
nextjs https://nextjs.org/
clerk https://clerk.com/
stripe (todo)

## Guides / Setup

### Local Stuff

After cloning the repo, cd to the project directory and run

```cp .env.example .env.local```


### Build / Running

All of these are npm commands that can be found in the package.json
```
npm run dev

npm run build

npm run start

npm run lint
```

### Setup Hosting

I'm using coolify to host the application

__TODO: add steps on how to host on my coolify vm__


### Setup Supabase

### Local Supabase for local dev

```
supabase init
supabase status
```
to get local keys info to put into .env.local

API URL -> NEXT_PUBLIC_SUPABASE_URL
anon key -> NEXT_PUBLIC_SUPABASE_ANON_KEY
service_role key -> SUPABASE_SERVICE_ROLE_KEY
__TODO: add steps on add a local supabase db for the app__

__TODO: add steps on add a supabase db for the app on my coolify vm__

### Setup Clerk

__TODO: add steps on how to add the application on clerk and how to configure the app to get it working__

### Setup Stripe

__TODO: add steps on how to setup stripe__


## Links

https://supabase.com/docs/guides/local-development/cli/getting-started#updating-the-supabase-cli