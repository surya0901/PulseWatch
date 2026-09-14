from alembic import context
from app.storage import Base, database_url
from sqlalchemy import create_engine

with create_engine(database_url()).connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
