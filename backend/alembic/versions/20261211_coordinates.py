"""Bridge legacy create_all/SQL deployments and the initial Alembic schema."""
from alembic import op
import sqlalchemy as sa
revision = '20261211_coordinates'
down_revision = '20261211_rearing'
branch_labels = None
depends_on = None

def upgrade():
    columns = {c['name'] for c in sa.inspect(op.get_bind()).get_columns('devices')}
    for name in ('lat', 'long'):
        if name not in columns:
            op.add_column('devices', sa.Column(name, sa.Double(), nullable=True))

def downgrade():
    # These columns predate this feature in SQL-initialized deployments; retain coordinates.
    pass
