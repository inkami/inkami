# Inkami

An open source manga server and reader.

## OPDS Support

Inkami supports the OPDS standard, allowing it to work with most reader applications.

### Authentication

For enhanced security, each user has a unique OPDS password, which can be found in the user settings. This password provides read-only access to your manga library and should be used when connecting to Inkami via OPDS.

When setting up your manga reader app, enter your username as the username and the OPDS password from your user settings as the password.

### OPDS v1.2

To connect your reader app, add the following URL:

```
http(s)://your-server(:25600)/opds/v1.2/
```

The OPDS v1.2 feed also implements the [OPDS Page Streaming Extension 1.2](https://anansi-project.github.io/docs/opds-pse/intro)

> [!NOTE]
> For manga stored as simple folders containing images, only page streaming is supported!

### OPDS v2

Support for OPDS v2 is planned and will be available soon.
