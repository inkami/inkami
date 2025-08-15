# Inkami

An open source manga server and reader.

## OPDS Support

Inkami supports the OPDS standard, allowing it to work with most reader applications.

### OPDS v1.2

To connect your reader app, add the following URL:

```
http(s)://your-server(:25600)(/baseUrl)/opds/v1.2/
```

The OPDS v1.2 feed also implements the [OPDS Page Streaming Extension 1.2](https://anansi-project.github.io/docs/opds-pse/intro)

> [!NOTE]
> For manga stored as simple folders containing images, only page streaming is supported!

### OPDS v2

Support for OPDS v2 is planned and will be available soon.
