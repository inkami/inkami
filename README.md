# Inkami

An open source manga server and reader.

## Table of Contents

-   [OPDS Support](#opds-support)
    -   [Authentication](#authentication)
    -   [OPDS v1.2](#opds-v12)
    -   [OPDS v2](#opds-v2)
-   [API Docs](#api-docs)
-   [License](#license)

## OPDS Support

Inkami supports the OPDS standard, allowing it to work with most reader applications.

### Authentication

For enhanced security, each user has a unique OPDS password, which can be found in the user settings. This password provides read-only access to your manga library and should be used when connecting to Inkami via OPDS.

When setting up your manga reader app, enter your username as the username and the OPDS password from your user settings as the password.

### OPDS v1.2

To connect your reader app, add the following URL:

```
http(s)://your-server(:52000)/opds/v1.2/
```

The OPDS v1.2 feed also implements the [OPDS Page Streaming Extension 1.2](https://anansi-project.github.io/docs/opds-pse/intro)

> [!NOTE]
> For manga stored as simple folders containing images, only page streaming is supported!

### OPDS v2

Support for OPDS v2 is planned and will be available soon.

## API Docs

Once your Inkami server is running, you can access the API documentation at:

```
http(s)://your-server(:52000)/api/docs/
```

This documentation always reflects the version of the server you’re currently using.

For the latest Inkami release, you can also view the official API docs online at: https://inkami.org/docs/.

## License

This project is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).  
See the [LICENSE](./LICENSE) file for details.
