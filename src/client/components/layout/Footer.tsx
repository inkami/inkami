import { VERSION } from '../../../common/version';

const Footer = () => {
    return (
        <footer className="flex items-center justify-center p-9 text-muted-foreground">
            Inkami v{VERSION}
        </footer>
    );
};

export default Footer;
