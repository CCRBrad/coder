package awsiamrds

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"fmt"
	"net/url"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/feature/rds/auth"
	"github.com/lib/pq"
	"golang.org/x/xerrors"

	"github.com/coder/coder/v2/coderd/database"
)

type awsIamRdsDriver struct {
	parent driver.Driver
	cfg    aws.Config
}

var (
	_ driver.Driver             = &awsIamRdsDriver{}
	_ database.ConnectorCreator = &awsIamRdsDriver{}
)

// Register initializes and registers our aws iam rds wrapped database driver.
func Register(ctx context.Context, parentName string) (string, error) {
	cfg, err := config.LoadDefaultConfig(ctx)
	if err != nil {
		return "", err
	}

	db, err := sql.Open(parentName, "")
	if err != nil {
		return "", err
	}
	defer func() {
		_ = db.Close()
	}()

	// create a new aws iam rds driver
	d := newDriver(db.Driver(), cfg)
	name := fmt.Sprintf("%s-awsiamrds", parentName)
	sql.Register(name, d)

	return name, nil
}

// newDriver will create a new *AwsIamRdsDriver using the environment aws session.
func newDriver(parentDriver driver.Driver, cfg aws.Config) *awsIamRdsDriver {
	return &awsIamRdsDriver{
		parent: parentDriver,
		cfg:    cfg,
	}
}

// Open creates a new connection to the database using the provided name.
func (d *awsIamRdsDriver) Open(name string) (driver.Conn, error) {
	// set password with signed aws authentication token for the rds instance
	nURL, err := getAuthenticatedURL(context.Background(), d.cfg, name)
	if err != nil {
		return nil, xerrors.Errorf("assigning authentication token to url: %w", err)
	}

	// make connection
	conn, err := d.parent.Open(nURL.String())
	if err != nil {
		return nil, xerrors.Errorf("opening connection with %s: %w", nURL.Redacted(), err)
	}

	return conn, nil
}

// Connector returns a driver.Connector that fetches a new authentication token for each connection.
func (d *awsIamRdsDriver) Connector(name string) (driver.Connector, error) {
	connector := &connector{
		url: name,
		cfg: d.cfg,
	}

	return connector, nil
}

func getAuthenticatedURL(ctx context.Context, cfg aws.Config, dbURL string) (*url.URL, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	nURL, err := url.Parse(dbURL)
	if err != nil {
		return nil, xerrors.Errorf("parsing dbURL: %w", err)
	}
	if nURL.User == nil || nURL.User.Username() == "" {
		return nil, xerrors.New("dbURL must include a username")
	}

	// generate a new rds session auth tokenized URL
	rdsEndpoint := fmt.Sprintf("%s:%s", nURL.Hostname(), nURL.Port())
	token, err := auth.BuildAuthToken(ctx, rdsEndpoint, cfg.Region, nURL.User.Username(), cfg.Credentials)
	if err != nil {
		return nil, xerrors.Errorf("building rds auth token: %w", err)
	}
	// set token as user password
	nURL.User = url.UserPassword(nURL.User.Username(), token)

	return nURL, nil
}

type connector struct {
	url    string
	cfg    aws.Config
	dialer pq.Dialer
}

var _ database.DialerConnector = &connector{}

func (c *connector) Connect(ctx context.Context) (driver.Conn, error) {
	nURL, err := getAuthenticatedURL(ctx, c.cfg, c.url)
	if err != nil {
		return nil, xerrors.Errorf("assigning authentication token to url: %w", err)
	}

	nc, err := pq.NewConnector(nURL.String())
	if err != nil {
		return nil, xerrors.Errorf("creating new connector: %w", err)
	}

	if c.dialer != nil {
		nc.Dialer(c.dialer)
	}

	return nc.Connect(ctx)
}

func (*connector) Driver() driver.Driver {
	return &pq.Driver{}
}

func (c *connector) Dialer(dialer pq.Dialer) {
	c.dialer = dialer
}
